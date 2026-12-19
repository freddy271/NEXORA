import "server-only";

import { BillingAccessError, requireFeature, requireWithinLimit } from "@/lib/billing/server";
import type { Feature } from "@/lib/billing/plans";

import { fail, type ActionResult } from "./action-result";
import type { ModuleContext } from "./context";

async function asResult(check: () => Promise<unknown>): Promise<ActionResult<never> | null> {
  try {
    await check();
    return null;
  } catch (error) {
    if (error instanceof BillingAccessError) return fail(error.message);
    throw error;
  }
}

/** Server-side plan check for actions. Returns a failed result, or null when allowed. */
export function checkFeature(feature: Feature) {
  return asResult(() => requireFeature(feature));
}

/** Server-side check of the plan's project limit before creating one. */
export async function checkProjectLimit({ supabase, workspaceId }: ModuleContext) {
  const { count, error } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId);
  if (error) return fail("Could not check your plan limits. Please try again.");
  return asResult(() => requireWithinLimit("projects", (count ?? 0) + 1));
}
