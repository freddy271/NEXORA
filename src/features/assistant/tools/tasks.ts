import "server-only";

import { z } from "zod";

import { createTask, updateTask } from "../../tasks/actions";
import { PRIORITY, TASK_STATUS } from "../../shared/options";
import type { Task } from "../../shared/types";
import {
  defineTool,
  likePattern,
  limitInput,
  memberName,
  plural,
  resolveAssignee,
  searchText,
  throwOnError,
  ToolError,
  truncate,
  type ToolContext,
} from "./define";

const TASK_COLUMNS =
  "id, title, description, status, priority, due_date, completed_at, assignee_id, project_id, contact_id, company_id, deal_id, created_at, updated_at";

const assigneeInput = z
  .string()
  .describe('Who the task is assigned to: "me", "unassigned", or a member user_id from list_team_members.');
const date = z.iso.date().describe("Date as YYYY-MM-DD.");

async function projectNames(ctx: ToolContext, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!unique.length) return new Map<string, string>();
  const res = await ctx.supabase.from("projects").select("id, name").eq("workspace_id", ctx.workspaceId).in("id", unique);
  return new Map((throwOnError(res, "projects") ?? []).map((p) => [p.id, p.name]));
}

export async function describeTasks(ctx: ToolContext, tasks: Pick<Task, "id" | "title" | "description" | "status" | "priority" | "due_date" | "completed_at" | "assignee_id" | "project_id" | "contact_id" | "company_id" | "deal_id">[]) {
  const projects = await projectNames(
    ctx,
    tasks.map((t) => t.project_id),
  );
  return tasks.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    due_date: t.due_date,
    overdue: Boolean(t.due_date && t.due_date < ctx.today && t.status !== "done" && t.status !== "cancelled"),
    completed_at: t.completed_at,
    assignee: memberName(ctx.members, t.assignee_id) ?? (t.assignee_id ? "Former member" : null),
    assignee_id: t.assignee_id,
    project: t.project_id ? { id: t.project_id, name: projects.get(t.project_id) ?? null } : null,
    contact_id: t.contact_id,
    company_id: t.company_id,
    deal_id: t.deal_id,
    description: truncate(t.description),
    link: t.project_id ? `/projects/${t.project_id}` : "/tasks",
  }));
}

export const searchTasks = defineTool({
  name: "search_tasks",
  label: "Searching tasks",
  kind: "read",
  description:
    "Find tasks in the workspace. Filter by text in the title, status, priority, assignee, linked project/contact/company/deal and due dates. " +
    "By default only open tasks (to do, in progress, in review) are returned; set include_closed to also get done and cancelled ones. " +
    "Returns the total number of matches and up to `limit` tasks sorted by due date.",
  input: z.object({
    query: searchText,
    status: z.array(z.enum(TASK_STATUS.values)).optional().describe("Only these statuses. Overrides include_closed."),
    priority: z.array(z.enum(PRIORITY.values)).optional(),
    assignee: assigneeInput.optional(),
    project_id: z.uuid().optional(),
    contact_id: z.uuid().optional(),
    company_id: z.uuid().optional(),
    deal_id: z.uuid().optional(),
    due_before: date.optional().describe("Due on or before this date (YYYY-MM-DD)."),
    due_after: date.optional().describe("Due on or after this date (YYYY-MM-DD)."),
    overdue: z.boolean().optional().describe("Only open tasks whose due date is before today."),
    completed_after: date.optional().describe("Only tasks completed on or after this date. Implies status done."),
    include_closed: z.boolean().default(false),
    limit: limitInput(100, 25),
  }),
  async run(ctx, input) {
    let q = ctx.supabase.from("tasks").select(TASK_COLUMNS, { count: "exact" }).eq("workspace_id", ctx.workspaceId);

    if (input.completed_after) {
      q = q.eq("status", "done").gte("completed_at", `${input.completed_after}T00:00:00Z`);
    } else if (input.status?.length) {
      q = q.in("status", input.status);
    } else if (!input.include_closed || input.overdue) {
      q = q.in("status", ["todo", "in_progress", "in_review"]);
    }
    if (input.priority?.length) q = q.in("priority", input.priority);
    if (input.assignee) {
      const id = resolveAssignee(ctx, input.assignee);
      q = id ? q.eq("assignee_id", id) : q.is("assignee_id", null);
    }
    if (input.project_id) q = q.eq("project_id", input.project_id);
    if (input.contact_id) q = q.eq("contact_id", input.contact_id);
    if (input.company_id) q = q.eq("company_id", input.company_id);
    if (input.deal_id) q = q.eq("deal_id", input.deal_id);
    if (input.due_before) q = q.lte("due_date", input.due_before);
    if (input.due_after) q = q.gte("due_date", input.due_after);
    if (input.overdue) q = q.lt("due_date", ctx.today);
    const pattern = likePattern(input.query);
    if (pattern) q = q.or(`title.ilike.${pattern},description.ilike.${pattern}`);

    const res = await q
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(input.limit);
    const rows = throwOnError(res, "tasks") ?? [];
    const total = res.count ?? rows.length;
    return {
      summary: `Found ${plural(total, "task")}`,
      href: input.project_id ? `/projects/${input.project_id}` : "/tasks",
      data: { total, returned: rows.length, tasks: await describeTasks(ctx, rows as Task[]) },
    };
  },
});

const taskFields = {
  description: z.string().max(10_000).nullable().optional(),
  priority: z.enum(PRIORITY.values).optional(),
  status: z.enum(TASK_STATUS.values).optional(),
  due_date: date.nullable().optional().describe("YYYY-MM-DD, or null to clear."),
  assignee: assigneeInput.nullable().optional(),
  project_id: z.uuid().nullable().optional(),
  contact_id: z.uuid().nullable().optional(),
  company_id: z.uuid().nullable().optional(),
  deal_id: z.uuid().nullable().optional(),
};

export const createTaskTool = defineTool({
  name: "create_task",
  label: "Creating a task",
  kind: "write",
  description:
    "Create a task in the workspace. Only call this when the user asked for a task to be created. " +
    "Look up project, contact, company or deal ids with the search tools first when the user names one. " +
    "Defaults: status to do, priority medium, unassigned.",
  input: z.object({ title: z.string().trim().min(1).max(300), ...taskFields }),
  async run(ctx, input) {
    const result = await createTask({
      title: input.title,
      description: input.description ?? null,
      priority: input.priority,
      status: input.status,
      due_date: input.due_date ?? null,
      assignee_id: input.assignee ? resolveAssignee(ctx, input.assignee) : null,
      project_id: input.project_id ?? null,
      contact_id: input.contact_id ?? null,
      company_id: input.company_id ?? null,
      deal_id: input.deal_id ?? null,
    });
    if (!result.ok) throw new ToolError(result.error);
    const [task] = await describeTasks(ctx, [result.data]);
    return { summary: `Created task “${result.data.title}”`, href: task!.link, data: { created: task } };
  },
});

export const updateTaskTool = defineTool({
  name: "update_task",
  label: "Updating a task",
  kind: "write",
  description:
    "Change an existing task: title, description, status (e.g. mark done), priority, due date, assignee or links. " +
    "Only the fields you pass are changed. Only call this when the user asked for the change. Find the task id with search_tasks first.",
  input: z.object({ id: z.uuid(), title: z.string().trim().min(1).max(300).optional(), ...taskFields }),
  async run(ctx, { id, ...changes }) {
    const res = await ctx.supabase.from("tasks").select("*").eq("workspace_id", ctx.workspaceId).eq("id", id).maybeSingle();
    const current = throwOnError(res, "task") as Task | null;
    if (!current) throw new ToolError("No task with that id in this workspace.");

    const pick = <K extends keyof typeof changes>(key: K, fallback: unknown) =>
      changes[key] === undefined ? fallback : changes[key];
    const result = await updateTask(id, {
      title: (pick("title", current.title) as string) ?? current.title,
      description: pick("description", current.description) as string | null,
      status: pick("status", current.status) as Task["status"],
      priority: pick("priority", current.priority) as Task["priority"],
      due_date: pick("due_date", current.due_date) as string | null,
      reminder_at: current.reminder_at,
      assignee_id:
        changes.assignee === undefined
          ? current.assignee_id
          : changes.assignee === null
            ? null
            : resolveAssignee(ctx, changes.assignee),
      project_id: pick("project_id", current.project_id) as string | null,
      contact_id: pick("contact_id", current.contact_id) as string | null,
      company_id: pick("company_id", current.company_id) as string | null,
      deal_id: pick("deal_id", current.deal_id) as string | null,
    });
    if (!result.ok) throw new ToolError(result.error);
    const [task] = await describeTasks(ctx, [result.data]);
    const verb = changes.status === "done" ? "Completed" : "Updated";
    return { summary: `${verb} task “${result.data.title}”`, href: task!.link, data: { updated: task } };
  },
});

export const taskTools = [searchTasks, createTaskTool, updateTaskTool];
