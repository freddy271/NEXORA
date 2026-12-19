import "server-only";

import { z } from "zod";

import { getDashboardData } from "../../dashboard/queries";
import { defineTool } from "./define";

export const workspaceOverview = defineTool({
  name: "get_workspace_overview",
  label: "Reading the workspace overview",
  kind: "read",
  description:
    "Headline numbers for the whole workspace: open and overdue tasks, tasks by status, tasks completed per day over the last 14 days, " +
    "active projects with progress, open pipeline value by stage, deals won this month and the latest activity. " +
    "A good first call for broad questions like 'how is the business doing' or 'what should I focus on'.",
  input: z.object({}),
  async run(ctx) {
    const d = await getDashboardData(ctx);
    return {
      summary: "Read the workspace overview",
      href: "/dashboard",
      data: {
        kpis: { ...d.kpis, currency: "USD" },
        tasks_by_status: d.tasksByStatus,
        completed_per_day_last_14_days: d.completionTrend,
        projects: d.projects
          .filter((p) => p.status !== "completed" && p.status !== "cancelled")
          .slice(0, 25)
          .map((p) => ({
            id: p.id,
            name: p.name,
            status: p.status,
            due_date: p.due_date,
            tasks_done: p.task_done,
            tasks_total: p.task_total,
            link: `/projects/${p.id}`,
          })),
        open_pipeline_by_stage: d.pipeline.map((s) => ({ stage: s.name, deals: s.count, value: s.value })),
        recent_activity: d.activities.map((a) => ({ type: a.type, subject: a.subject, occurred_at: a.occurred_at, context: a.context, link: a.href })),
        workspace_is_empty: d.isEmpty,
      },
    };
  },
});

export const listTeamMembers = defineTool({
  name: "list_team_members",
  label: "Looking up the team",
  kind: "read",
  description: "List the workspace members with their user_id, name and role. Use it to resolve a person's name before assigning work.",
  input: z.object({}),
  async run(ctx) {
    return {
      summary: `Found ${ctx.members.length} team member${ctx.members.length === 1 ? "" : "s"}`,
      data: {
        members: ctx.members.map((m) => ({
          user_id: m.user_id,
          name: m.full_name ?? "Unnamed member",
          role: m.role,
          is_you: m.user_id === ctx.userId,
        })),
      },
    };
  },
});

export const workspaceTools = [workspaceOverview, listTeamMembers];
