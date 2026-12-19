import "server-only";

import type { ModuleContext } from "../shared/context";
import type { Department, Employee, TimeOffRequest } from "./types";

const EMPLOYEE_COLUMNS =
  "id, workspace_id, user_id, department_id, manager_id, first_name, last_name, email, phone, job_title, employment_type, status, location, start_date, end_date, time_off_allowance, notes, created_at, updated_at";
const TIME_OFF_COLUMNS =
  "id, workspace_id, employee_id, type, start_date, end_date, days, status, note, reviewed_by, reviewed_at, created_by, created_at";

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Failed to load ${what}: ${result.error.message}`);
  return result.data as T;
}

const normalizeEmployee = (e: Employee): Employee => ({ ...e, time_off_allowance: Number(e.time_off_allowance) });
const normalizeTimeOff = (r: TimeOffRequest): TimeOffRequest => ({ ...r, days: Number(r.days) });

export async function listEmployees({ supabase, workspaceId }: ModuleContext) {
  const res = await supabase.from("employees").select(EMPLOYEE_COLUMNS).eq("workspace_id", workspaceId).order("first_name").limit(5000);
  return ((must(res, "employees") ?? []) as Employee[]).map(normalizeEmployee);
}

export async function getEmployee({ supabase, workspaceId }: ModuleContext, id: string) {
  const res = await supabase.from("employees").select(EMPLOYEE_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  const e = must(res, "employee") as Employee | null;
  return e ? normalizeEmployee(e) : null;
}

export async function listDepartments({ supabase, workspaceId }: ModuleContext) {
  const res = await supabase
    .from("departments")
    .select("id, workspace_id, name, description, manager_id")
    .eq("workspace_id", workspaceId)
    .order("name");
  return (must(res, "departments") ?? []) as Department[];
}

export async function listTimeOff(
  { supabase, workspaceId }: ModuleContext,
  { employeeId, from, limit = 1000 }: { employeeId?: string; from?: string; limit?: number } = {},
) {
  let q = supabase.from("time_off_requests").select(TIME_OFF_COLUMNS).eq("workspace_id", workspaceId);
  if (employeeId) q = q.eq("employee_id", employeeId);
  if (from) q = q.gte("end_date", from);
  const res = await q.order("start_date", { ascending: false }).limit(limit);
  return ((must(res, "time off") ?? []) as TimeOffRequest[]).map(normalizeTimeOff);
}
