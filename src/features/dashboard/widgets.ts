import { z } from "zod";

import type { Feature } from "@/lib/billing/plans";

/**
 * Widget registry. Adding a widget = add its type here, give it a definition,
 * and render it in components/widget-renderer.tsx.
 */
export const WIDGET_TYPES = [
  "kpis",
  "my-tasks",
  "upcoming-tasks",
  "project-progress",
  "pipeline-by-stage",
  "task-status",
  "completion-trend",
  "recent-activity",
  "recent-contacts",
  "finance-summary",
  "cash-flow",
  "unpaid-invoices",
  "inventory-overview",
  "low-stock",
  "whos-out",
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

export const WIDGET_SIZES = ["sm", "md", "lg"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];

export interface WidgetDef {
  title: string;
  description: string;
  module: "Overview" | "Tasks" | "Projects" | "CRM" | "Finance" | "Inventory" | "Team";
  defaultSize: WidgetSize;
  sizes: readonly WidgetSize[];
  /** Paid feature the widget's data comes from (see src/lib/billing/plans.ts). */
  feature?: Feature;
}

export const WIDGETS: Record<WidgetType, WidgetDef> = {
  kpis: {
    title: "Key metrics",
    description: "Open tasks, active projects, open pipeline and deals won this month.",
    module: "Overview",
    defaultSize: "lg",
    sizes: ["md", "lg"],
  },
  "my-tasks": {
    title: "My tasks",
    description: "Open tasks assigned to you, soonest due first.",
    module: "Tasks",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
  },
  "upcoming-tasks": {
    title: "Due soon",
    description: "Overdue tasks and tasks due in the next 7 days, across the team.",
    module: "Tasks",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
  },
  "task-status": {
    title: "Tasks by status",
    description: "How open work is distributed across statuses.",
    module: "Tasks",
    defaultSize: "sm",
    sizes: ["sm", "md"],
  },
  "completion-trend": {
    title: "Tasks completed",
    description: "Tasks completed per day over the last 14 days.",
    module: "Tasks",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
  },
  "project-progress": {
    title: "Project progress",
    description: "Active projects with completion and due dates.",
    module: "Projects",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
  },
  "pipeline-by-stage": {
    title: "Pipeline by stage",
    description: "Open deal value in each stage of your sales pipeline.",
    module: "CRM",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
    feature: "crm",
  },
  "recent-activity": {
    title: "Recent activity",
    description: "Latest notes, calls, emails and meetings.",
    module: "CRM",
    defaultSize: "sm",
    sizes: ["sm", "md"],
  },
  "recent-contacts": {
    title: "New contacts",
    description: "The most recently added contacts and leads.",
    module: "CRM",
    defaultSize: "sm",
    sizes: ["sm", "md"],
    feature: "crm",
  },
  "finance-summary": {
    title: "Finances",
    description: "Income, expenses and profit this month, and what clients owe you.",
    module: "Finance",
    defaultSize: "lg",
    sizes: ["md", "lg"],
  },
  "cash-flow": {
    title: "Cash flow",
    description: "Income against expenses for the last 6 months.",
    module: "Finance",
    defaultSize: "md",
    sizes: ["md", "lg"],
  },
  "unpaid-invoices": {
    title: "Unpaid invoices",
    description: "Sent invoices still waiting for payment, overdue first.",
    module: "Finance",
    defaultSize: "sm",
    sizes: ["sm", "md"],
    feature: "invoices",
  },
  "inventory-overview": {
    title: "Inventory",
    description: "Stock value at cost, active products and items running low.",
    module: "Inventory",
    defaultSize: "sm",
    sizes: ["sm", "md"],
    feature: "inventory",
  },
  "low-stock": {
    title: "Low stock",
    description: "Products at or below their reorder point, most urgent first.",
    module: "Inventory",
    defaultSize: "md",
    sizes: ["sm", "md", "lg"],
    feature: "inventory",
  },
  "whos-out": {
    title: "Who's out",
    description: "People on approved time off today and this week, and requests to review.",
    module: "Team",
    defaultSize: "sm",
    sizes: ["sm", "md"],
    feature: "team",
  },
};

export const widgetSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(WIDGET_TYPES),
  size: z.enum(WIDGET_SIZES),
});
export type Widget = z.infer<typeof widgetSchema>;

export const layoutSchema = z
  .array(widgetSchema)
  .max(40)
  .refine((ws) => new Set(ws.map((w) => w.id)).size === ws.length, { error: "Duplicate widget ids" });

export const DEFAULT_LAYOUT: Widget[] = [
  { id: "default-kpis", type: "kpis", size: "lg" },
  { id: "default-finance", type: "finance-summary", size: "lg" },
  { id: "default-my-tasks", type: "my-tasks", size: "md" },
  { id: "default-pipeline", type: "pipeline-by-stage", size: "md" },
  { id: "default-projects", type: "project-progress", size: "md" },
  { id: "default-cash-flow", type: "cash-flow", size: "md" },
  { id: "default-trend", type: "completion-trend", size: "md" },
  { id: "default-status", type: "task-status", size: "sm" },
  { id: "default-upcoming", type: "upcoming-tasks", size: "md" },
  { id: "default-activity", type: "recent-activity", size: "sm" },
];

/** Drop widgets whose type no longer exists and coerce invalid sizes. */
export function sanitizeLayout(raw: unknown): Widget[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: Widget[] = [];
  for (const item of raw) {
    const parsed = widgetSchema.safeParse(item);
    if (!parsed.success || seen.has(parsed.data.id)) continue;
    const def = WIDGETS[parsed.data.type];
    seen.add(parsed.data.id);
    out.push({ ...parsed.data, size: def.sizes.includes(parsed.data.size) ? parsed.data.size : def.defaultSize });
  }
  return out;
}
