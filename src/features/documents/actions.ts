"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentBilling } from "@/lib/billing/server";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkFeature } from "../shared/billing";
import { canWrite, getModuleContext, type ModuleContext } from "../shared/context";
import { idSchema } from "../shared/validation";
import { storageFileName } from "./files";
import { DOCUMENT_COLUMNS, listDocuments, normalizeDocuments } from "./queries";
import {
  documentInputSchema,
  folderInputSchema,
  idListSchema,
  uploadRequestSchema,
  type DocumentInput,
  type FolderInput,
  type UploadRequest,
} from "./schema";
import type { AttachmentTarget, DocumentFile, DocumentFolder, DocumentLinks, LinkField, UploadTicket } from "./types";

const BUCKET = "documents";
const NO_PERMISSION = "You have view-only access to this workspace.";
const LINK_FIELDS = ["project_id", "task_id", "company_id", "deal_id"] as const satisfies readonly LinkField[];
/** Uploads that were started but never finished are cleaned up after this. */
const STALE_PENDING_MS = 60 * 60 * 1000;

function revalidate(links?: Partial<DocumentLinks>[]) {
  revalidatePath("/documents");
  for (const l of links ?? []) {
    if (l.project_id) revalidatePath(`/projects/${l.project_id}`);
    if (l.company_id) revalidatePath(`/crm/companies/${l.company_id}`);
    if (l.task_id) revalidatePath("/tasks");
    if (l.deal_id) revalidatePath("/crm");
  }
}

/** CRM links need the CRM feature (RLS enforces the same rule). */
async function checkLinks(links: Partial<DocumentLinks>) {
  if (links.company_id || links.deal_id) return checkFeature("crm");
  return null;
}

async function removeObjects(ctx: ModuleContext, paths: string[]) {
  if (!paths.length) return true;
  const { error } = await ctx.supabase.storage.from(BUCKET).remove(paths);
  if (error) console.error("[documents] remove objects:", error.message);
  return !error;
}

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export async function createFolder(input: FolderInput): Promise<ActionResult<DocumentFolder>> {
  const parsed = folderInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("document_folders")
    .insert({ name: parsed.data.name, parent_id: parsed.data.parent_id, workspace_id: ctx.workspaceId })
    .select("id, workspace_id, parent_id, name, created_at, updated_at")
    .single();
  if (error) {
    if (error.code === "23505") return fail("A folder with this name already exists here.", { name: ["Name already used here"] });
    return fromDbError(error, "folder");
  }
  revalidate();
  return ok(data);
}

export async function renameFolder(id: string, input: { name: string }): Promise<ActionResult<DocumentFolder>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = folderInputSchema.pick({ name: true }).safeParse(input);
  if (!parsedId.success) return fail("Invalid folder.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("document_folders")
    .update({ name: parsed.data.name })
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, workspace_id, parent_id, name, created_at, updated_at")
    .single();
  if (error) {
    if (error.code === "23505") return fail("A folder with this name already exists here.", { name: ["Name already used here"] });
    return fromDbError(error, "folder");
  }
  revalidate();
  return ok(data);
}

/** Deletes a folder and moves its files and subfolders up one level. */
export async function deleteFolder(id: string): Promise<ActionResult<{ parentId: string | null }>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid folder.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data: folder, error: readError } = await ctx.supabase
    .from("document_folders")
    .select("id, parent_id")
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (readError) return fromDbError(readError, "folder");
  if (!folder) return fail("This folder was not found or was already deleted.");

  const parentId = folder.parent_id;
  const moveFolders = await ctx.supabase
    .from("document_folders")
    .update({ parent_id: parentId })
    .eq("workspace_id", ctx.workspaceId)
    .eq("parent_id", folder.id);
  if (moveFolders.error) {
    if (moveFolders.error.code === "23505")
      return fail("A subfolder has the same name as a folder one level up. Rename it, then try again.");
    return fromDbError(moveFolders.error, "folder");
  }
  const moveFiles = await ctx.supabase
    .from("documents")
    .update({ folder_id: parentId })
    .eq("workspace_id", ctx.workspaceId)
    .eq("folder_id", folder.id);
  if (moveFiles.error) return fromDbError(moveFiles.error, "file");

  const { error } = await ctx.supabase.from("document_folders").delete().eq("id", folder.id).eq("workspace_id", ctx.workspaceId);
  if (error) return fromDbError(error, "folder");
  revalidate();
  return ok({ parentId });
}

// ---------------------------------------------------------------------------
// Uploads: prepare (row + quota) -> browser uploads to storage -> finalize
// ---------------------------------------------------------------------------

async function cleanupStalePending(ctx: ModuleContext) {
  const before = new Date(Date.now() - STALE_PENDING_MS).toISOString();
  const { data } = await ctx.supabase
    .from("documents")
    .select("id, storage_path")
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "pending")
    .eq("uploaded_by", ctx.userId)
    .lt("created_at", before)
    .limit(100);
  if (!data?.length) return;
  await removeObjects(
    ctx,
    data.map((d) => d.storage_path),
  );
  await ctx.supabase
    .from("documents")
    .delete()
    .in(
      "id",
      data.map((d) => d.id),
    );
}

export async function prepareUploads(input: UploadRequest): Promise<ActionResult<UploadTicket[]>> {
  const parsed = uploadRequestSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const { files, folder_id, links } = parsed.data;

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);
  const gated = await checkLinks(links);
  if (gated) return gated;

  await cleanupStalePending(ctx);

  // Friendly quota message before anything is written; the insert trigger
  // and finalize_document() enforce the same limit in the database.
  const [{ data: used, error: usageError }, billing] = await Promise.all([
    ctx.supabase.rpc("workspace_storage_used", { ws: ctx.workspaceId }),
    getCurrentBilling(),
  ]);
  if (usageError) return fail("Could not check your storage. Please try again.");
  const limitGb = billing.entitlements.limits.storageGb;
  const incoming = files.reduce((sum, f) => sum + f.size, 0);
  if (limitGb !== null && Number(used ?? 0) + incoming > limitGb * 1024 ** 3) {
    return fail(`Not enough storage left on your plan (${limitGb} GB). Upgrade your plan in Settings > Billing or delete files.`);
  }

  const rows = files.map((f) => {
    const id = crypto.randomUUID();
    return {
      id,
      workspace_id: ctx.workspaceId,
      folder_id,
      ...links,
      name: f.name,
      mime_type: f.type || null,
      size_bytes: f.size,
      storage_path: `${ctx.workspaceId}/${id}/${storageFileName(f.name)}`,
    };
  });
  const { error } = await ctx.supabase.from("documents").insert(rows);
  if (error) return fromDbError(error, "file");

  return ok(rows.map((r) => ({ id: r.id, path: r.storage_path, name: r.name })));
}

export async function finalizeUploads(ids: string[]): Promise<ActionResult<{ done: DocumentFile[]; failed: string[] }>> {
  const parsed = idListSchema.safeParse(ids);
  if (!parsed.success) return fail("Invalid upload.");
  const ctx = await getModuleContext();

  const done: DocumentFile[] = [];
  const failed: string[] = [];
  let quotaHit = false;
  for (const id of parsed.data) {
    const { data, error } = await ctx.supabase.rpc("finalize_document", { p_id: id });
    if (error || !data) {
      if (error?.hint === "plan_limit") quotaHit = true;
      else console.error("[documents] finalize:", error?.message);
      failed.push(id);
    } else {
      done.push(...normalizeDocuments([data]));
    }
  }
  if (failed.length) await discardPending(ctx, failed);
  revalidate(done);
  if (quotaHit && !done.length) return fail("Storage limit reached for your plan. Upgrade your plan in Settings > Billing.");
  return ok({ done, failed });
}

async function discardPending(ctx: ModuleContext, ids: string[]) {
  const { data } = await ctx.supabase
    .from("documents")
    .select("id, storage_path")
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "pending")
    .in("id", ids);
  if (!data?.length) return;
  await removeObjects(
    ctx,
    data.map((d) => d.storage_path),
  );
  await ctx.supabase
    .from("documents")
    .delete()
    .in(
      "id",
      data.map((d) => d.id),
    );
}

/** Drops uploads that failed or were cancelled in the browser. */
export async function cancelUploads(ids: string[]): Promise<ActionResult<null>> {
  const parsed = idListSchema.safeParse(ids);
  if (!parsed.success) return fail("Invalid upload.");
  const ctx = await getModuleContext();
  await discardPending(ctx, parsed.data);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export async function updateDocument(id: string, input: DocumentInput): Promise<ActionResult<DocumentFile>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = documentInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid file.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data: before } = await ctx.supabase
    .from("documents")
    .select("project_id, task_id, company_id, deal_id")
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (!before) return fail("This file was not found.");
  // Only adding or changing a CRM link needs CRM; keeping one doesn't.
  if (
    (parsed.data.company_id && parsed.data.company_id !== before.company_id) ||
    (parsed.data.deal_id && parsed.data.deal_id !== before.deal_id)
  ) {
    const gated = await checkLinks(parsed.data);
    if (gated) return gated;
  }

  const { data, error } = await ctx.supabase
    .from("documents")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select(DOCUMENT_COLUMNS)
    .single();
  if (error) return fromDbError(error, "file");
  revalidate([before, data]);
  return ok(normalizeDocuments([data])[0]!);
}

export async function moveDocuments(ids: string[], folderId: string | null): Promise<ActionResult<null>> {
  const parsed = idListSchema.safeParse(ids);
  const parsedFolder = idSchema.nullable().safeParse(folderId);
  if (!parsed.success || !parsedFolder.success) return fail("Invalid move.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { error } = await ctx.supabase
    .from("documents")
    .update({ folder_id: parsedFolder.data })
    .eq("workspace_id", ctx.workspaceId)
    .in("id", parsed.data);
  if (error) return fromDbError(error, "file");
  revalidate();
  return ok(null);
}

/** Attach an existing file to a record, or detach it (`attach = false`). */
export async function setDocumentLink(
  id: string,
  target: AttachmentTarget,
  attach: boolean,
): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  const parsedTarget = z.object({ field: z.enum(LINK_FIELDS), id: idSchema }).safeParse(target);
  if (!parsedId.success || !parsedTarget.success) return fail("Invalid file.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);
  const { field, id: targetId } = parsedTarget.data;
  if (attach) {
    const gated = await checkLinks({ [field]: targetId });
    if (gated) return gated;
  }

  let query = ctx.supabase
    .from("documents")
    .update({ [field]: attach ? targetId : null } as Partial<DocumentLinks>)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId);
  if (!attach) query = query.eq(field, targetId);
  const { error } = await query;
  if (error) return fromDbError(error, "file");
  revalidate([{ [field]: targetId }]);
  return ok(null);
}

export async function deleteDocument(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid file.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data: doc, error: readError } = await ctx.supabase
    .from("documents")
    .select("id, storage_path, project_id, task_id, company_id, deal_id")
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (readError) return fromDbError(readError, "file");
  if (!doc) return fail("This file was not found or was already deleted.");

  // Remove the stored file first, so a failure never leaves an orphaned file.
  if (!(await removeObjects(ctx, [doc.storage_path]))) return fail("Could not delete the file. Please try again.");
  const { error } = await ctx.supabase.from("documents").delete().eq("id", doc.id).eq("workspace_id", ctx.workspaceId);
  if (error) return fromDbError(error, "file");
  revalidate([doc]);
  return ok(null);
}

/** Short-lived link to view or download a file. */
export async function getDocumentUrl(id: string, mode: "view" | "download"): Promise<ActionResult<{ url: string }>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid file.");
  const ctx = await getModuleContext();

  const { data: doc } = await ctx.supabase
    .from("documents")
    .select("name, storage_path")
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "ready")
    .maybeSingle();
  if (!doc) return fail("This file was not found.");

  const { data, error } = await ctx.supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.storage_path, 300, mode === "download" ? { download: doc.name } : undefined);
  if (error || !data) {
    console.error("[documents] signed url:", error?.message);
    return fail("Could not open this file. Please try again.");
  }
  return ok({ url: data.signedUrl });
}

/** Files attached to one record, for panels inside dialogs. */
export async function listAttachments(target: AttachmentTarget): Promise<ActionResult<DocumentFile[]>> {
  const parsed = z.object({ field: z.enum(LINK_FIELDS), id: idSchema }).safeParse(target);
  if (!parsed.success) return fail("Invalid record.");
  const ctx = await getModuleContext();
  try {
    return ok(await listDocuments(ctx, { target: parsed.data }));
  } catch (error) {
    console.error(error);
    return fail("Could not load attachments.");
  }
}

/** Recent files that can be attached to a record (excluding ones already on it). */
export async function searchAttachableDocuments(
  target: AttachmentTarget,
  search: string,
): Promise<ActionResult<DocumentFile[]>> {
  const parsed = z
    .object({ field: z.enum(LINK_FIELDS), id: idSchema, search: z.string().trim().max(100) })
    .safeParse({ ...target, search });
  if (!parsed.success) return fail("Invalid search.");
  const ctx = await getModuleContext();
  try {
    const docs = await listDocuments(ctx, { search: parsed.data.search || undefined });
    return ok(docs.filter((d) => d[parsed.data.field] !== parsed.data.id).slice(0, 20));
  } catch (error) {
    console.error(error);
    return fail("Could not search files.");
  }
}
