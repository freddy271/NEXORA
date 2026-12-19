import type { WorkspaceRole } from "@/lib/supabase/database.types";

export type { WorkspaceRole };

export const WORKSPACE_ROLES: readonly WorkspaceRole[] = ["owner", "admin", "member", "viewer"];

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

const RANK: Record<WorkspaceRole, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };

/** True when `role` is at least as privileged as `minimum`. */
export function hasMinimumRole(role: WorkspaceRole, minimum: WorkspaceRole) {
  return RANK[role] >= RANK[minimum];
}

export const canManageWorkspace = (role: WorkspaceRole) => hasMinimumRole(role, "admin");
