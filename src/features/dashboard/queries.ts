import "server-only";

import { addDays, format, startOfMonth, subDays } from "date-fns";

import { listDealStages, listDeals } from "../crm/queries";
import { getFinanceOverview, listDocuments } from "../finance/queries";
import { listProjects } from "../projects/queries";
import type { ModuleContext } from "../shared/context";
import { fullName } from "../shared/format";
import { TASK_STATUS, type TaskStatus } from "../shared/options";
import type { Activity, Task } from "../shared/types";
import type { DashboardData } from "./types";
import { DEFAULT_LAYOUT, sanitizeLayout, type Widget } from "./widgets";

export async function getDashboardLayout({ supabase, workspaceId, userId }: ModuleContext): Promise<Widget[]> {
  if (!userId) return DEFAULT_LAYOUT;
  const { data, error } = await supabase
    .from("dashboard_layouts")
    .select("widgets")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[dashboard] layout:", error.message);
    return DEFAULT_LAYOUT;
  }
  return (data && sanitizeLayout(data.widgets)) ?? DEFAULT_LAYOUT;
}

const OPEN_TASK_COLUMNS =
  "id, workspace_id, project_id, contact_id, company_id, deal_id, title, description, status, priority, due_date, reminder_at, completed_at, position, assignee_id, created_by, created_at, updated_at";

/** Finance widgets degrade to empty states instead of failing the whole dashboard. */
async function getFinanceWidgets(ctx: ModuleContext): Promise<DashboardData["finance"]> {
  try {
    const [overview, invoices] = await Promise.all([getFinanceOverview(ctx, 6), listDocuments(ctx, "invoice", { limit: 300 })]);
    const unpaid = invoices
      .filter((d) => d.status === "sent" || d.status === "partial")
      .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
      .slice(0, 8);
    const companyIds = [...new Set(unpaid.flatMap((d) => (d.company_id ? [d.company_id] : [])))];
    const { data: companies } = companyIds.length
      ? await ctx.supabase.from("companies").select("id, name").eq("workspace_id", ctx.workspaceId).in("id", companyIds)
      : { data: [] as { id: string; name: string }[] };
    const companyNames = new Map((companies ?? []).map((c) => [c.id, c.name]));
    const unpaidInvoices = unpaid.map((d) => ({
        id: d.id,
        number: d.number,
        status: d.status,
        kind: d.kind,
        due_date: d.due_date,
        total: d.total,
        amount_paid: d.amount_paid,
        company: d.company_id ? (companyNames.get(d.company_id) ?? null) : null,
      }));
    return { overview, unpaidInvoices };
  } catch (error) {
    console.error("[dashboard] finance:", error instanceof Error ? error.message : error);
    return { overview: null, unpaidInvoices: [] };
  }
}

export async function getDashboardData(ctx: ModuleContext): Promise<DashboardData> {
  const { supabase, workspaceId, userId } = ctx;
  const now = new Date();
  const today = format(now, "yyyy-MM-dd");
  const weekAhead = format(addDays(now, 7), "yyyy-MM-dd");
  const trendStart = subDays(now, 13);
  trendStart.setHours(0, 0, 0, 0);

  const countStatus = (status: TaskStatus) =>
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("status", status);

  const [openRes, doneCount, cancelledCount, completedRes, projects, stages, deals, contactsRes, contactCount, activitiesRes, finance] =
    await Promise.all([
      supabase
        .from("tasks")
        .select(OPEN_TASK_COLUMNS)
        .eq("workspace_id", workspaceId)
        .in("status", ["todo", "in_progress", "in_review"])
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(1000),
      countStatus("done"),
      countStatus("cancelled"),
      supabase
        .from("tasks")
        .select("completed_at")
        .eq("workspace_id", workspaceId)
        .eq("status", "done")
        .gte("completed_at", trendStart.toISOString())
        .limit(5000),
      listProjects(ctx),
      listDealStages(ctx),
      listDeals(ctx),
      supabase
        .from("contacts")
        .select("id, first_name, last_name, job_title, lifecycle_stage, created_at, company_id")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("contacts").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId),
      supabase
        .from("activities")
        .select("id, type, subject, occurred_at, contact_id, company_id, project_id, deal_id")
        .eq("workspace_id", workspaceId)
        .order("occurred_at", { ascending: false })
        .limit(10),
      getFinanceWidgets(ctx),
    ]);

  for (const r of [openRes, completedRes, contactsRes, activitiesRes]) {
    if (r.error) throw new Error(`Failed to load dashboard: ${r.error.message}`);
  }

  const openTasks = (openRes.data ?? []) as Task[];
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today);

  // Tasks
  const myTasks = userId ? openTasks.filter((t) => t.assignee_id === userId).slice(0, 8) : [];
  const upcomingTasks = openTasks.filter((t) => t.due_date && t.due_date <= weekAhead).slice(0, 8);
  const statusCounts: Record<TaskStatus, number> = { todo: 0, in_progress: 0, in_review: 0, done: 0, cancelled: 0 };
  for (const t of openTasks) statusCounts[t.status] += 1;
  statusCounts.done = doneCount.count ?? 0;
  statusCounts.cancelled = cancelledCount.count ?? 0;

  const trend = new Map<string, number>();
  for (let i = 0; i < 14; i++) trend.set(format(addDays(trendStart, i), "yyyy-MM-dd"), 0);
  for (const row of completedRes.data ?? []) {
    if (!row.completed_at) continue;
    const key = format(new Date(row.completed_at as string), "yyyy-MM-dd");
    if (trend.has(key)) trend.set(key, trend.get(key)! + 1);
  }

  // Projects
  const activeProjects = projects.filter((p) => p.status === "active" || p.status === "planning" || p.status === "on_hold");
  const projectsDueSoon = activeProjects.filter((p) => p.due_date && p.due_date <= weekAhead).length;

  // Pipeline
  const stageMap = new Map(stages.map((s) => [s.id, s]));
  const monthStart = startOfMonth(now).toISOString();
  let openPipeline = 0;
  let openDeals = 0;
  let wonThisMonth = 0;
  let wonDealsThisMonth = 0;
  const byStage = new Map<string, { value: number; count: number }>();
  for (const d of deals) {
    const stage = stageMap.get(d.stage_id);
    if (!stage) continue;
    if (stage.is_won) {
      if (d.closed_at && d.closed_at >= monthStart) {
        wonThisMonth += d.value;
        wonDealsThisMonth += 1;
      }
    } else if (!stage.is_lost) {
      openPipeline += d.value;
      openDeals += 1;
      const s = byStage.get(stage.id) ?? { value: 0, count: 0 };
      s.value += d.value;
      s.count += 1;
      byStage.set(stage.id, s);
    }
  }
  const pipeline = stages
    .filter((s) => !s.is_won && !s.is_lost)
    .map((s) => ({ stageId: s.id, name: s.name, value: byStage.get(s.id)?.value ?? 0, count: byStage.get(s.id)?.count ?? 0 }));

  // Activity feed with a link to where it happened.
  const contactNames = new Map((contactsRes.data ?? []).map((c) => [c.id as string, fullName(c.first_name, c.last_name)]));
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const activities = ((activitiesRes.data ?? []) as Pick<
    Activity,
    "id" | "type" | "subject" | "occurred_at" | "contact_id" | "company_id" | "project_id" | "deal_id"
  >[]).map((a) => ({
    id: a.id,
    type: a.type,
    subject: a.subject,
    occurred_at: a.occurred_at,
    href: a.contact_id
      ? `/crm/contacts/${a.contact_id}`
      : a.company_id
        ? `/crm/companies/${a.company_id}`
        : a.project_id
          ? `/projects/${a.project_id}`
          : a.deal_id
            ? "/crm?tab=pipeline"
            : null,
    context: (a.contact_id && contactNames.get(a.contact_id)) || (a.project_id && projectNames.get(a.project_id)) || null,
  }));

  const totalTasks = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return {
    kpis: {
      openTasks: openTasks.length,
      overdueTasks: overdue.length,
      activeProjects: activeProjects.length,
      projectsDueSoon,
      openPipeline,
      openDeals,
      wonThisMonth,
      wonDealsThisMonth,
    },
    myTasks,
    upcomingTasks,
    tasksByStatus: TASK_STATUS.values.map((status) => ({ status, count: statusCounts[status] })),
    completionTrend: [...trend.entries()].map(([date, count]) => ({ date, count })),
    projects: activeProjects
      .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
      .slice(0, 8),
    pipeline,
    activities,
    recentContacts: (contactsRes.data ?? []) as DashboardData["recentContacts"],
    finance,
    isEmpty: totalTasks === 0 && projects.length === 0 && (contactCount.count ?? 0) === 0 && deals.length === 0,
  };
}
