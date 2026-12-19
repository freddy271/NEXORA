import "server-only";

import { createClient } from "@/lib/supabase/server";
import { hasMinimumRole, type WorkspaceRole } from "@/lib/workspace/roles";
import { getCurrentWorkspace } from "@/lib/workspace/server";

/** Members and above can create, edit and delete records; viewers are read-only. */
export function canWrite(role: WorkspaceRole): boolean {
  return hasMinimumRole(role, "member");
}

/**
 * Resolve the signed-in user's active workspace and a Supabase client that
 * acts as that user (RLS enforced). Every module query and action goes
 * through this, so data is always scoped to the active workspace. The role
 * check in actions is for clear error messages; RLS is the real boundary.
 */
export async function getModuleContext() {
  const [{ workspace, role, user }, supabase] = await Promise.all([getCurrentWorkspace(), createClient()]);
  return { supabase, workspaceId: workspace.id, workspace, role, userId: user.id };
}

export type ModuleContext = Awaited<ReturnType<typeof getModuleContext>>;
