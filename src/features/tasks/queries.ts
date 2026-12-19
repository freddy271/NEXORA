import "server-only";

import type { ModuleContext } from "../shared/context";
import type { Task } from "../shared/types";

export interface TaskFilters {
  projectId?: string | null;
  contactId?: string | null;
  companyId?: string | null;
  dealId?: string | null;
  assigneeId?: string | null;
  limit?: number;
}

const TASK_COLUMNS =
  "id, workspace_id, project_id, contact_id, company_id, deal_id, title, description, status, priority, due_date, reminder_at, completed_at, position, assignee_id, created_by, created_at, updated_at";

export async function listTasks({ supabase, workspaceId }: ModuleContext, filters: TaskFilters = {}) {
  let query = supabase.from("tasks").select(TASK_COLUMNS).eq("workspace_id", workspaceId);
  if (filters.projectId) query = query.eq("project_id", filters.projectId);
  if (filters.contactId) query = query.eq("contact_id", filters.contactId);
  if (filters.companyId) query = query.eq("company_id", filters.companyId);
  if (filters.dealId) query = query.eq("deal_id", filters.dealId);
  if (filters.assigneeId) query = query.eq("assignee_id", filters.assigneeId);

  const { data, error } = await query
    .order("position", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(filters.limit ?? 1000);

  if (error) throw new Error(`Failed to load tasks: ${error.message}`);
  return (data ?? []) as Task[];
}
