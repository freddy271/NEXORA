import "server-only";

import { format } from "date-fns";
import { FolderKanban } from "lucide-react";

import { listProjects } from "../../projects/queries";
import { progressPercent } from "../../projects/progress";
import { PROJECT_STATUS } from "../../shared/options";
import { inRange, sum } from "../aggregate";
import type { AnalyticsSource } from "../types";

const OPEN = new Set(["planning", "active", "on_hold"]);

export const projectsSource: AnalyticsSource = {
  id: "projects",
  title: "Projects",
  description: "Delivery and progress across client work.",
  icon: FolderKanban,
  async load(ctx, range) {
    const projects = await listProjects(ctx);
    const today = format(new Date(), "yyyy-MM-dd");
    const open = projects.filter((p) => OPEN.has(p.status));
    const dueInRange = (r: { from: string; to: string }) =>
      projects.filter((p) => p.due_date && inRange(p.due_date, r) && p.status !== "cancelled");
    // Projects have no completion timestamp yet; "last updated while completed"
    // stands in for it. (Guess: good enough until a completed_at column exists.)
    const completedIn = (r: { from: string; to: string }) =>
      projects.filter((p) => p.status === "completed" && inRange(p.updated_at, r)).length;

    return {
      truncated: projects.length >= 500,
      metrics: [
        {
          id: "started",
          label: "Projects created",
          value: projects.filter((p) => inRange(p.created_at, range)).length,
          previous: projects.filter((p) => inRange(p.created_at, range.previous)).length,
          format: "number",
          href: "/projects",
        },
        {
          id: "completed",
          label: "Projects completed",
          value: completedIn(range),
          previous: completedIn(range.previous),
          format: "number",
          better: "up",
          hint: "By the date they were marked complete",
        },
        {
          id: "due",
          label: "Due in this period",
          value: dueInRange(range).length,
          format: "number",
          hint: `${dueInRange(range).filter((p) => p.status === "completed").length} already completed`,
        },
        {
          id: "overdue",
          label: "Overdue right now",
          value: open.filter((p) => p.due_date && p.due_date < today).length,
          format: "number",
          hint: `${open.length} open projects`,
          href: "/projects",
        },
        {
          id: "budget",
          label: "Budget in open projects",
          value: sum(open.map((p) => p.budget ?? 0)),
          format: "currency",
        },
      ],
      charts: [
        {
          kind: "category",
          id: "projects-progress",
          title: "Progress of open projects",
          description: "Share of each project's tasks that are done.",
          format: "percent",
          rows: open
            .filter((p) => p.task_total > 0)
            .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
            .slice(0, 8)
            .map((p) => ({ label: p.name, value: progressPercent(p) / 100, href: `/projects/${p.id}` })),
          emptyText: "No open projects with tasks yet.",
        },
        {
          kind: "category",
          id: "projects-by-status",
          title: "Projects by status",
          description: "All projects, right now.",
          format: "number",
          rows: PROJECT_STATUS.options.map((s) => ({
            label: s.label,
            value: projects.filter((p) => p.status === s.value).length,
            href: "/projects",
          })),
          emptyText: "No projects yet.",
        },
      ],
    };
  },
};
