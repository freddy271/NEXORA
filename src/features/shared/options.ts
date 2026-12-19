/**
 * Single source of truth for enumerations shared by the database (check
 * constraints in 20261219110000_core_modules.sql), validation and the UI.
 */

export type Tone = "neutral" | "blue" | "violet" | "amber" | "green" | "red" | "slate";

export interface OptionDef<V extends string> {
  value: V;
  label: string;
  tone: Tone;
}

export function defineOptions<const V extends string>(options: readonly OptionDef<V>[]) {
  const values = options.map((o) => o.value) as unknown as readonly [V, ...V[]];
  const byValue = Object.fromEntries(options.map((o) => [o.value, o])) as Record<V, OptionDef<V>>;
  return { options, values, get: (v: V) => byValue[v] };
}

export const TASK_STATUS = defineOptions([
  { value: "todo", label: "To do", tone: "slate" },
  { value: "in_progress", label: "In progress", tone: "blue" },
  { value: "in_review", label: "In review", tone: "violet" },
  { value: "done", label: "Done", tone: "green" },
  { value: "cancelled", label: "Cancelled", tone: "neutral" },
] as const);
export type TaskStatus = (typeof TASK_STATUS.values)[number];

export const PRIORITY = defineOptions([
  { value: "low", label: "Low", tone: "slate" },
  { value: "medium", label: "Medium", tone: "blue" },
  { value: "high", label: "High", tone: "amber" },
  { value: "urgent", label: "Urgent", tone: "red" },
] as const);
export type Priority = (typeof PRIORITY.values)[number];

export const PROJECT_STATUS = defineOptions([
  { value: "planning", label: "Planning", tone: "slate" },
  { value: "active", label: "Active", tone: "blue" },
  { value: "on_hold", label: "On hold", tone: "amber" },
  { value: "completed", label: "Completed", tone: "green" },
  { value: "cancelled", label: "Cancelled", tone: "neutral" },
] as const);
export type ProjectStatus = (typeof PROJECT_STATUS.values)[number];

export const LIFECYCLE_STAGE = defineOptions([
  { value: "lead", label: "Lead", tone: "violet" },
  { value: "prospect", label: "Prospect", tone: "blue" },
  { value: "customer", label: "Customer", tone: "green" },
  { value: "churned", label: "Churned", tone: "neutral" },
] as const);
export type LifecycleStage = (typeof LIFECYCLE_STAGE.values)[number];

export const ACTIVITY_TYPE = defineOptions([
  { value: "note", label: "Note", tone: "slate" },
  { value: "call", label: "Call", tone: "blue" },
  { value: "email", label: "Email", tone: "violet" },
  { value: "meeting", label: "Meeting", tone: "amber" },
] as const);
export type ActivityType = (typeof ACTIVITY_TYPE.values)[number];

export const PROJECT_COLORS = [
  "indigo",
  "blue",
  "teal",
  "green",
  "amber",
  "orange",
  "rose",
  "violet",
  "slate",
] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

/** Swatch classes for project colors (kept literal so Tailwind can see them). */
export const PROJECT_COLOR_CLASS: Record<ProjectColor, string> = {
  indigo: "bg-indigo-500",
  blue: "bg-blue-500",
  teal: "bg-teal-500",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  orange: "bg-orange-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  slate: "bg-slate-500",
};

export function projectColorClass(color: string): string {
  return PROJECT_COLOR_CLASS[color as ProjectColor] ?? PROJECT_COLOR_CLASS.indigo;
}

export const TONE_CLASS: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-transparent",
  slate:
    "bg-slate-500/10 text-slate-700 border-slate-500/20 dark:text-slate-300",
  blue: "bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-300",
  violet:
    "bg-violet-500/10 text-violet-700 border-violet-500/20 dark:text-violet-300",
  amber:
    "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  green:
    "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300",
  red: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-300",
};

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground/50",
  slate: "bg-slate-400",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  amber: "bg-amber-500",
  green: "bg-emerald-500",
  red: "bg-red-500",
};
