"use server";

import { revalidatePath } from "next/cache";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkProjectLimit } from "../shared/billing";
import { canWrite, getModuleContext } from "../shared/context";
import type { Project } from "../shared/types";
import { idSchema } from "../shared/validation";
import { projectInputSchema, type ProjectInput } from "./schema";

const NO_PERMISSION = "You have view-only access to this workspace.";

function revalidate(project?: Pick<Project, "id" | "company_id"> | null) {
  revalidatePath("/projects");
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  if (project?.id) revalidatePath(`/projects/${project.id}`);
  if (project?.company_id) revalidatePath(`/crm/companies/${project.company_id}`);
}

export async function createProject(input: ProjectInput): Promise<ActionResult<Project>> {
  const parsed = projectInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);
  const limited = await checkProjectLimit(ctx);
  if (limited) return limited;

  const { data, error } = await ctx.supabase
    .from("projects")
    .insert({ ...parsed.data, owner_id: parsed.data.owner_id ?? ctx.userId, workspace_id: ctx.workspaceId })
    .select()
    .single();

  if (error) return fromDbError(error, "project");
  revalidate(data as Project);
  return ok(data as Project);
}

export async function updateProject(id: string, input: ProjectInput): Promise<ActionResult<Project>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = projectInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid project.");
  if (!parsed.success) return fromZodError(parsed.error);

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("projects")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();

  if (error) return fromDbError(error, "project");
  revalidate(data as Project);
  return ok(data as Project);
}

export async function deleteProject(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid project.");

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  // Linked tasks and activities are kept and simply unlinked (ON DELETE SET NULL).
  const { data, error } = await ctx.supabase
    .from("projects")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, company_id")
    .maybeSingle();

  if (error) return fromDbError(error, "project");
  if (!data) return fail("This project was not found or was already deleted.");
  revalidate(data);
  return ok(null);
}
