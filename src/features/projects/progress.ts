import type { Project } from "../shared/types";

export interface ProjectWithProgress extends Project {
  task_total: number;
  task_done: number;
}

export function progressPercent(p: Pick<ProjectWithProgress, "task_total" | "task_done" | "status">): number {
  if (p.status === "completed") return 100;
  if (!p.task_total) return 0;
  return Math.round((p.task_done / p.task_total) * 100);
}
