import "server-only";

import type { ModuleContext } from "../shared/context";
import type { Project } from "../shared/types";
import type { ProjectWithProgress } from "./progress";

const PROJECT_COLUMNS =
  "id, workspace_id, company_id, name, description, status, priority, color, start_date, due_date, budget, owner_id, created_at, updated_at";

async function attachProgress(ctx: ModuleContext, projects: Project[]): Promise<ProjectWithProgress[]> {
  if (!projects.length) return [];
  const { data, error } = await ctx.supabase
    .from("project_task_counts")
    .select("project_id, total, done")
    .eq("workspace_id", ctx.workspaceId)
    .in(
      "project_id",
      projects.map((p) => p.id),
    );
  if (error) throw new Error(`Failed to load project progress: ${error.message}`);
  const counts = new Map((data ?? []).map((r) => [r.project_id as string, r]));
  return projects.map((p) => ({
    ...p,
    budget: p.budget === null ? null : Number(p.budget),
    task_total: Number(counts.get(p.id)?.total ?? 0),
    task_done: Number(counts.get(p.id)?.done ?? 0),
  }));
}

export async function listProjects(ctx: ModuleContext, { companyId }: { companyId?: string } = {}) {
  let query = ctx.supabase.from("projects").select(PROJECT_COLUMNS).eq("workspace_id", ctx.workspaceId);
  if (companyId) query = query.eq("company_id", companyId);
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(500);
  if (error) throw new Error(`Failed to load projects: ${error.message}`);
  return attachProgress(ctx, (data ?? []) as Project[]);
}

export async function getProject(ctx: ModuleContext, id: string) {
  const { data, error } = await ctx.supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("workspace_id", ctx.workspaceId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Failed to load project: ${error.message}`);
  if (!data) return null;
  const [project] = await attachProgress(ctx, [data as Project]);
  return project!;
}
