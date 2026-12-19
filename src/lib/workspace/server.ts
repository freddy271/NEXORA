import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { requireUser, type CurrentUser } from "@/lib/auth";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { WorkspaceRole } from "@/lib/workspace/roles";

export const WORKSPACE_COOKIE = "nexora_workspace";

export type Workspace = Pick<Tables<"workspaces">, "id" | "name" | "slug" | "created_at">;

export type WorkspaceMembership = {
  workspace: Workspace;
  role: WorkspaceRole;
};

export type CurrentWorkspace = WorkspaceMembership & { user: CurrentUser };

/** Every workspace the signed-in user belongs to, oldest first. Memoized per request. */
export const listMyWorkspaces = cache(async (): Promise<WorkspaceMembership[]> => {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("workspace_members")
    .select("role, created_at, workspace:workspaces!inner(id, name, slug, created_at)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Could not load workspaces: ${error.message}`);

  return (data ?? []).map((row) => ({
    role: row.role,
    workspace: row.workspace as Workspace,
  }));
});

/**
 * The active workspace for this request: the one saved in the workspace
 * cookie if the user still belongs to it, otherwise their first workspace.
 * Redirects to /login when signed out and to /onboarding when the user has
 * no workspace yet. Memoized per request.
 *
 * Authorization note: this is a convenience for rendering. Every query is
 * still enforced by row-level security on the database.
 */
export const getCurrentWorkspace = cache(async (): Promise<CurrentWorkspace> => {
  const user = await requireUser();
  const memberships = await listMyWorkspaces();
  if (memberships.length === 0) redirect("/onboarding");

  const saved = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const active = memberships.find((m) => m.workspace.id === saved) ?? memberships[0];

  return { ...active, user };
});
