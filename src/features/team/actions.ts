"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { canManageWorkspace, WORKSPACE_ROLES, type WorkspaceRole } from "@/lib/workspace/roles";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkFeature } from "../shared/billing";
import { canWrite, getModuleContext, type ModuleContext } from "../shared/context";
import { idSchema } from "../shared/validation";
import {
  departmentInputSchema,
  employeeInputSchema,
  timeOffInputSchema,
  type DepartmentInput,
  type EmployeeInput,
  type TimeOffInput,
} from "./schema";
import type { Department, Employee, TimeOffRequest } from "./types";

const NOT_ADMIN = "Only workspace owners and admins can manage the team.";
const NO_PERMISSION = "You have view-only access to this workspace.";

function revalidateTeam(employeeId?: string | null) {
  revalidatePath("/team");
  revalidatePath("/dashboard");
  if (employeeId) revalidatePath(`/team/${employeeId}`);
}

type Gate = ModuleContext | ActionResult<never>;
const isFailure = (v: Gate): v is ActionResult<never> => "ok" in v;

/** Owner/admin on a plan with the "team" feature (RLS enforces the same). */
async function teamAdmin(): Promise<Gate> {
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail(NOT_ADMIN);
  return (await checkFeature("team")) ?? ctx;
}

/** Any writer on a plan with the "team" feature. */
async function teamWriter(): Promise<Gate> {
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);
  return (await checkFeature("team")) ?? ctx;
}

const toEmployee = (e: Employee): Employee => ({ ...e, time_off_allowance: Number(e.time_off_allowance) });
const toTimeOff = (r: TimeOffRequest): TimeOffRequest => ({ ...r, days: Number(r.days) });

function employeeDbError(error: Parameters<typeof fromDbError>[0]): ActionResult<never> {
  if (error.code === "23505") return fail("That member is already linked to another employee.", { user_id: ["Already linked"] });
  if (error.code === "23503" && error.message.includes("workspace_members"))
    return fail("Only members of this workspace can be linked.", { user_id: ["Not a workspace member"] });
  return fromDbError(error, "employee");
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

export async function createEmployee(input: EmployeeInput): Promise<ActionResult<Employee>> {
  const parsed = employeeInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await teamAdmin();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("employees")
    .insert({ ...parsed.data, workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return employeeDbError(error);
  revalidateTeam();
  return ok(toEmployee(data as Employee));
}

export async function updateEmployee(id: string, input: EmployeeInput): Promise<ActionResult<Employee>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = employeeInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid employee.");
  if (!parsed.success) return fromZodError(parsed.error);
  if (parsed.data.manager_id === parsedId.data) return fail("Someone can't be their own manager.", { manager_id: ["Choose someone else"] });
  const ctx = await teamAdmin();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("employees")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return employeeDbError(error);
  revalidateTeam(id);
  return ok(toEmployee(data as Employee));
}

export async function deleteEmployee(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid employee.");
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail(NOT_ADMIN);

  const { data, error } = await ctx.supabase
    .from("employees")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return fromDbError(error, "employee");
  if (!data) return fail("This employee was not found or was already deleted.");
  revalidateTeam();
  return ok(null);
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

function departmentDbError(error: Parameters<typeof fromDbError>[0]): ActionResult<never> {
  if (error.code === "23505") return fail("A department with this name already exists.", { name: ["Name is already in use"] });
  return fromDbError(error, "department");
}

export async function createDepartment(input: DepartmentInput): Promise<ActionResult<Department>> {
  const parsed = departmentInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await teamAdmin();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("departments")
    .insert({ ...parsed.data, workspace_id: ctx.workspaceId })
    .select("id, workspace_id, name, description, manager_id")
    .single();
  if (error) return departmentDbError(error);
  revalidateTeam();
  return ok(data as Department);
}

export async function updateDepartment(id: string, input: DepartmentInput): Promise<ActionResult<Department>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = departmentInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid department.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await teamAdmin();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("departments")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, workspace_id, name, description, manager_id")
    .single();
  if (error) return departmentDbError(error);
  revalidateTeam();
  return ok(data as Department);
}

export async function deleteDepartment(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid department.");
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail(NOT_ADMIN);

  const { data, error } = await ctx.supabase
    .from("departments")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return fromDbError(error, "department");
  if (!data) return fail("This department was not found or was already deleted.");
  revalidateTeam();
  return ok(null);
}

// ---------------------------------------------------------------------------
// Time off
// ---------------------------------------------------------------------------

export async function createTimeOff(input: TimeOffInput): Promise<ActionResult<TimeOffRequest>> {
  const parsed = timeOffInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await teamWriter();
  if (isFailure(ctx)) return ctx;
  const status = canManageWorkspace(ctx.role) ? parsed.data.status : "pending";
  if (status === "cancelled") return fail("Choose pending, approved or declined.");

  const { data, error } = await ctx.supabase
    .from("time_off_requests")
    .insert({ ...parsed.data, status, workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return fromDbError(error, "time off request");
  revalidateTeam(parsed.data.employee_id);
  return ok(toTimeOff(data as TimeOffRequest));
}

const reviewSchema = z.object({ id: z.uuid(), status: z.enum(["approved", "declined", "cancelled", "pending"]) });

/** Approve or decline (owners/admins), or cancel (admins, or the requester while pending). The database enforces who may do what. */
export async function setTimeOffStatus(id: string, status: TimeOffRequest["status"]): Promise<ActionResult<TimeOffRequest>> {
  const parsed = reviewSchema.safeParse({ id, status });
  if (!parsed.success) return fail("Invalid request.");
  const ctx = await teamWriter();
  if (isFailure(ctx)) return ctx;
  if (parsed.data.status !== "cancelled" && !canManageWorkspace(ctx.role)) {
    return fail("Only owners and admins can approve or decline time off.");
  }

  const { data, error } = await ctx.supabase
    .from("time_off_requests")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .maybeSingle();
  if (error) return fromDbError(error, "time off request");
  if (!data) return fail("This request was not found.");
  revalidateTeam(data.employee_id);
  return ok(toTimeOff(data as TimeOffRequest));
}

export async function deleteTimeOff(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid request.");
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail("Only owners and admins can delete time off. Cancel the request instead.");

  const { data, error } = await ctx.supabase
    .from("time_off_requests")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("employee_id")
    .maybeSingle();
  if (error) return fromDbError(error, "time off request");
  if (!data) return fail("This request was not found or was already deleted.");
  revalidateTeam(data.employee_id);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Workspace members (roles). Available on every plan.
// ---------------------------------------------------------------------------

const memberSchema = z.object({ userId: z.uuid(), role: z.enum(WORKSPACE_ROLES as [WorkspaceRole, ...WorkspaceRole[]]) });

export async function changeMemberRole(userId: string, role: WorkspaceRole): Promise<ActionResult<null>> {
  const parsed = memberSchema.safeParse({ userId, role });
  if (!parsed.success) return fail("Invalid member or role.");
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail("Only owners and admins can change roles.");
  if (parsed.data.role === "owner" && ctx.role !== "owner") return fail("Only an owner can make someone an owner.");

  const { data, error } = await ctx.supabase
    .from("workspace_members")
    .update({ role: parsed.data.role })
    .eq("workspace_id", ctx.workspaceId)
    .eq("user_id", parsed.data.userId)
    .select("user_id")
    .maybeSingle();
  if (error?.code === "23514") return fail("A workspace must keep at least one owner.");
  if (error?.code === "42501") return fail("Only an owner can change an owner's role.");
  if (error) return fromDbError(error, "member");
  if (!data) return fail("This member was not found.");
  revalidatePath("/team");
  revalidatePath("/settings");
  return ok(null);
}

export async function removeMember(userId: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(userId);
  if (!parsedId.success) return fail("Invalid member.");
  const ctx = await getModuleContext();
  if (!canManageWorkspace(ctx.role)) return fail("Only owners and admins can remove members.");
  if (parsedId.data === ctx.userId) return fail("You can't remove yourself here.");

  const { data, error } = await ctx.supabase
    .from("workspace_members")
    .delete()
    .eq("workspace_id", ctx.workspaceId)
    .eq("user_id", parsedId.data)
    .select("user_id")
    .maybeSingle();
  if (error?.code === "23514") return fail("A workspace must keep at least one owner.");
  if (error?.code === "42501") return fail("Only an owner can remove another owner.");
  if (error) return fromDbError(error, "member");
  if (!data) return fail("This member was not found.");
  revalidatePath("/team");
  revalidatePath("/settings");
  return ok(null);
}
