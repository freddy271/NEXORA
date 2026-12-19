import "server-only";

import { getCurrentBilling } from "@/lib/billing/server";

import type { ModuleContext } from "../shared/context";
import type { AttachmentTarget, DocumentFile, DocumentFolder, StorageUsage } from "./types";

export const DOCUMENT_COLUMNS =
  "id, workspace_id, folder_id, name, storage_path, mime_type, size_bytes, status, project_id, task_id, company_id, deal_id, uploaded_by, created_at, updated_at";

const GB = 1024 ** 3;

function normalize(rows: unknown[] | null): DocumentFile[] {
  return ((rows ?? []) as DocumentFile[]).map((d) => ({ ...d, size_bytes: Number(d.size_bytes) }));
}

export async function listFolders({ supabase, workspaceId }: ModuleContext): Promise<DocumentFolder[]> {
  const { data, error } = await supabase
    .from("document_folders")
    .select("id, workspace_id, parent_id, name, created_at, updated_at")
    .eq("workspace_id", workspaceId)
    .order("name")
    .limit(2000);
  if (error) throw new Error(`Failed to load folders: ${error.message}`);
  return data ?? [];
}

/**
 * Ready files in the workspace. `folderId` null means the top level; leave it
 * undefined to search every folder.
 */
export async function listDocuments(
  { supabase, workspaceId }: ModuleContext,
  { folderId, search, target }: { folderId?: string | null; search?: string; target?: AttachmentTarget } = {},
): Promise<DocumentFile[]> {
  let query = supabase.from("documents").select(DOCUMENT_COLUMNS).eq("workspace_id", workspaceId).eq("status", "ready");
  if (target) query = query.eq(target.field, target.id);
  else if (folderId === null) query = query.is("folder_id", null);
  else if (folderId) query = query.eq("folder_id", folderId);
  if (search) query = query.ilike("name", `%${search.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error(`Failed to load documents: ${error.message}`);
  return normalize(data);
}

export async function getStorageUsage(ctx: ModuleContext): Promise<StorageUsage> {
  const [{ data, error }, billing] = await Promise.all([
    ctx.supabase.rpc("workspace_storage_used", { ws: ctx.workspaceId }),
    getCurrentBilling(),
  ]);
  if (error) throw new Error(`Failed to load storage usage: ${error.message}`);
  const gb = billing.entitlements.limits.storageGb;
  return { usedBytes: Number(data ?? 0), limitBytes: gb === null ? null : gb * GB };
}

export { normalize as normalizeDocuments };
