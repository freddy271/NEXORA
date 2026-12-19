import "server-only";

import { z } from "zod";

import { getProject } from "../../projects/queries";
import { PROJECT_STATUS } from "../../shared/options";
import type { Project } from "../../shared/types";
import { describeTasks } from "./tasks";
import { defineTool, likePattern, limitInput, memberName, plural, searchText, throwOnError, ToolError, truncate, type ToolContext } from "./define";

async function companyNames(ctx: ToolContext, ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!unique.length) return new Map<string, string>();
  const res = await ctx.supabase.from("companies").select("id, name").eq("workspace_id", ctx.workspaceId).in("id", unique);
  return new Map((throwOnError(res, "companies") ?? []).map((c) => [c.id, c.name]));
}

async function progressFor(ctx: ToolContext, ids: string[]) {
  if (!ids.length) return new Map<string, { total: number; done: number }>();
  const res = await ctx.supabase
    .from("project_task_counts")
    .select("project_id, total, done")
    .eq("workspace_id", ctx.workspaceId)
    .in("project_id", ids);
  return new Map(
    (throwOnError(res, "project progress") ?? []).map((r) => [
      r.project_id as string,
      { total: Number(r.total ?? 0), done: Number(r.done ?? 0) },
    ]),
  );
}

function describeProject(
  ctx: ToolContext,
  p: Project,
  progress: { total: number; done: number } | undefined,
  company: string | null,
) {
  const total = progress?.total ?? 0;
  const done = progress?.done ?? 0;
  const closed = p.status === "completed" || p.status === "cancelled";
  return {
    id: p.id,
    name: p.name,
    status: p.status,
    priority: p.priority,
    start_date: p.start_date,
    due_date: p.due_date,
    overdue: Boolean(p.due_date && p.due_date < ctx.today && !closed),
    budget: p.budget === null ? null : Number(p.budget),
    client: p.company_id ? { id: p.company_id, name: company } : null,
    owner: memberName(ctx.members, p.owner_id),
    tasks_total: total,
    tasks_done: done,
    percent_complete: total ? Math.round((done / total) * 100) : null,
    description: truncate(p.description),
    link: `/projects/${p.id}`,
  };
}

export const searchProjects = defineTool({
  name: "search_projects",
  label: "Searching projects",
  kind: "read",
  description:
    "Find projects by name, status or client company. Returns each project's status, dates, budget, client and task progress " +
    "(tasks done of total). Use it to judge which projects are behind or due soon.",
  input: z.object({
    query: searchText,
    status: z.array(z.enum(PROJECT_STATUS.values)).optional(),
    company_id: z.uuid().optional().describe("Client company id."),
    due_before: z.iso.date().optional().describe("Due on or before this date (YYYY-MM-DD)."),
    limit: limitInput(100, 30),
  }),
  async run(ctx, input) {
    let q = ctx.supabase
      .from("projects")
      .select(
        "id, workspace_id, company_id, name, description, status, priority, color, start_date, due_date, budget, owner_id, created_at, updated_at",
        { count: "exact" },
      )
      .eq("workspace_id", ctx.workspaceId);
    if (input.status?.length) q = q.in("status", input.status);
    if (input.company_id) q = q.eq("company_id", input.company_id);
    if (input.due_before) q = q.lte("due_date", input.due_before);
    const pattern = likePattern(input.query);
    if (pattern) q = q.or(`name.ilike.${pattern},description.ilike.${pattern}`);
    const res = await q.order("due_date", { ascending: true, nullsFirst: false }).limit(input.limit);
    const rows = (throwOnError(res, "projects") ?? []) as Project[];
    const [progress, companies] = await Promise.all([
      progressFor(
        ctx,
        rows.map((p) => p.id),
      ),
      companyNames(
        ctx,
        rows.map((p) => p.company_id),
      ),
    ]);
    const total = res.count ?? rows.length;
    return {
      summary: `Found ${plural(total, "project")}`,
      href: "/projects",
      data: {
        total,
        projects: rows.map((p) =>
          describeProject(ctx, p, progress.get(p.id), p.company_id ? (companies.get(p.company_id) ?? null) : null),
        ),
      },
    };
  },
});

export const getProjectTool = defineTool({
  name: "get_project",
  label: "Reading a project",
  kind: "read",
  description: "Full detail for one project: fields, client, progress, its tasks (open first) and recent activity notes.",
  input: z.object({ id: z.uuid() }),
  async run(ctx, { id }) {
    const project = await getProject(ctx, id);
    if (!project) throw new ToolError("No project with that id in this workspace.");
    const [tasksRes, activitiesRes, companies] = await Promise.all([
      ctx.supabase
        .from("tasks")
        .select("id, title, description, status, priority, due_date, completed_at, assignee_id, project_id, contact_id, company_id, deal_id")
        .eq("workspace_id", ctx.workspaceId)
        .eq("project_id", id)
        .order("status", { ascending: true })
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(60),
      ctx.supabase
        .from("activities")
        .select("type, subject, body, occurred_at")
        .eq("workspace_id", ctx.workspaceId)
        .eq("project_id", id)
        .order("occurred_at", { ascending: false })
        .limit(10),
      companyNames(ctx, [project.company_id]),
    ]);
    const tasks = throwOnError(tasksRes, "project tasks") ?? [];
    const order = { in_progress: 0, in_review: 1, todo: 2, done: 3, cancelled: 4 } as const;
    tasks.sort((a, b) => order[a.status as keyof typeof order] - order[b.status as keyof typeof order]);
    return {
      summary: `Read project “${project.name}”`,
      href: `/projects/${id}`,
      data: {
        project: describeProject(
          ctx,
          project,
          { total: project.task_total, done: project.task_done },
          project.company_id ? (companies.get(project.company_id) ?? null) : null,
        ),
        tasks: await describeTasks(ctx, tasks as Parameters<typeof describeTasks>[1]),
        recent_activity: (throwOnError(activitiesRes, "project activity") ?? []).map((a) => ({
          ...a,
          body: truncate(a.body, 400),
        })),
      },
    };
  },
});

export const projectTools = [searchProjects, getProjectTool];
