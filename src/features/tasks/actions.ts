"use server";

import { revalidatePath } from "next/cache";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { canWrite, getModuleContext } from "../shared/context";
import type { Task } from "../shared/types";
import { idSchema } from "../shared/validation";
import { taskInputSchema, taskMoveSchema, type TaskInput } from "./schema";

const NO_PERMISSION = "You have view-only access to this workspace.";

function revalidate(task?: Pick<Task, "project_id" | "contact_id" | "company_id"> | null) {
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  if (task?.project_id) revalidatePath(`/projects/${task.project_id}`);
  if (task?.contact_id) revalidatePath(`/crm/contacts/${task.contact_id}`);
  if (task?.company_id) revalidatePath(`/crm/companies/${task.company_id}`);
}

export async function createTask(input: TaskInput): Promise<ActionResult<Task>> {
  const parsed = taskInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  // New tasks go to the top of their column.
  const { data: first } = await ctx.supabase
    .from("tasks")
    .select("position")
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", parsed.data.status)
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();

  const { data, error } = await ctx.supabase
    .from("tasks")
    .insert({
      ...parsed.data,
      workspace_id: ctx.workspaceId,
      position: (first?.position ?? 1024) - 1024,
    })
    .select()
    .single();

  if (error) return fromDbError(error, "task");
  revalidate(data as Task);
  return ok(data as Task);
}

export async function updateTask(id: string, input: TaskInput): Promise<ActionResult<Task>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = taskInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid task.");
  if (!parsed.success) return fromZodError(parsed.error);

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();

  if (error) return fromDbError(error, "task");
  revalidate(data as Task);
  return ok(data as Task);
}

/** Quick status change (checkbox, board column). */
export async function setTaskStatus(id: string, status: Task["status"]): Promise<ActionResult<Task>> {
  const parsed = taskMoveSchema.pick({ id: true, status: true }).safeParse({ id, status });
  if (!parsed.success) return fail("Invalid status change.");

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();

  if (error) return fromDbError(error, "task");
  revalidate(data as Task);
  return ok(data as Task);
}

/** Drag and drop on the board: new status and fractional position. */
export async function moveTask(input: { id: string; status: Task["status"]; position: number }): Promise<ActionResult<Task>> {
  const parsed = taskMoveSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid move.");

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("tasks")
    .update({ status: parsed.data.status, position: parsed.data.position })
    .eq("id", parsed.data.id)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();

  if (error) return fromDbError(error, "task");
  revalidate(data as Task);
  return ok(data as Task);
}

export async function deleteTask(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid task.");

  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("tasks")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("project_id, contact_id, company_id")
    .maybeSingle();

  if (error) return fromDbError(error, "task");
  if (!data) return fail("This task was not found or was already deleted.");
  revalidate(data);
  return ok(null);
}
