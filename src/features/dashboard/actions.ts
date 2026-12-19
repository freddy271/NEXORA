"use server";

import { fail, fromDbError, ok, type ActionResult } from "../shared/action-result";
import { getModuleContext } from "../shared/context";
import { layoutSchema, type Widget } from "./widgets";

/** Save the signed-in user's dashboard layout for the active workspace. */
export async function saveDashboardLayout(widgets: Widget[]): Promise<ActionResult<null>> {
  const parsed = layoutSchema.safeParse(widgets);
  if (!parsed.success) return fail("That dashboard layout is invalid.");

  const ctx = await getModuleContext();
  if (!ctx.userId) return fail("Your session has expired. Please sign in again.");

  const { error } = await ctx.supabase
    .from("dashboard_layouts")
    .upsert(
      { workspace_id: ctx.workspaceId, user_id: ctx.userId, widgets: parsed.data },
      { onConflict: "workspace_id,user_id" },
    );
  if (error) return fromDbError(error, "dashboard layout");
  // No revalidation: the client already shows the new layout.
  return ok(null);
}
