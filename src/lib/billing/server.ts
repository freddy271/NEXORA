import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { canManageWorkspace, type WorkspaceRole } from "@/lib/workspace/roles";
import { getCurrentWorkspace } from "@/lib/workspace/server";
import { effectivePlan, entitlementsFor, hasFeature, isWithinLimit, minimumPlanFor } from "./entitlements";
import { PLANS, type Feature, type PlanId, type PlanLimits } from "./plans";

export type WorkspaceSubscription = {
  workspace_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: string;
  status: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  trial_end: string | null;
};

/** Owners and admins manage billing, matching who can manage the workspace. */
export function canManageBilling(role: WorkspaceRole): boolean {
  return canManageWorkspace(role);
}

/** Thrown when the current workspace's plan doesn't allow an action. */
export class BillingAccessError extends Error {
  readonly status = 402;
  constructor(
    message: string,
    readonly code: "feature_not_in_plan" | "limit_reached",
    readonly requiredPlan: PlanId,
  ) {
    super(message);
    this.name = "BillingAccessError";
  }
}

/** Reads the subscription with the user's own session, so RLS applies. */
export async function readWorkspaceSubscription(workspaceId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workspace_subscriptions")
    .select(
      "workspace_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end, cancel_at_period_end, cancel_at, trial_end",
    )
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data satisfies WorkspaceSubscription | null;
}

/** Memoized per request. Use readWorkspaceSubscription() to re-read after a write. */
export const getWorkspaceSubscription = cache(readWorkspaceSubscription);

/**
 * Billing state of the active workspace. Like getCurrentWorkspace(), redirects
 * to /login when signed out and to /onboarding without a workspace.
 */
export const getCurrentBilling = cache(async () => {
  const current = await getCurrentWorkspace();
  const subscription = await getWorkspaceSubscription(current.workspace.id);
  const plan = effectivePlan(subscription);
  return {
    workspace: current.workspace,
    role: current.role,
    user: current.user,
    subscription,
    plan,
    entitlements: entitlementsFor(plan),
  };
});

/**
 * Server-side gate for paid features. Call at the top of any server action or
 * route handler that touches a paid module. Throws BillingAccessError.
 */
export async function requireFeature(feature: Feature) {
  const billing = await getCurrentBilling();
  if (!hasFeature(billing.plan, feature)) {
    const required = minimumPlanFor(feature);
    throw new BillingAccessError(
      `${PLANS[required].name} plan or higher is required for this feature.`,
      "feature_not_in_plan",
      required,
    );
  }
  return billing;
}

/** Server-side gate for plan limits. `nextUsage` is the count after the action. */
export async function requireWithinLimit(limit: keyof PlanLimits, nextUsage: number) {
  const billing = await getCurrentBilling();
  if (!isWithinLimit(billing.plan, limit, nextUsage)) {
    const required =
      (["pro", "business", "enterprise"] as const).find((p) => isWithinLimit(p, limit, nextUsage)) ?? "enterprise";
    throw new BillingAccessError(
      `Your ${PLANS[billing.plan].name} plan limit has been reached. Upgrade to ${PLANS[required].name} for more.`,
      "limit_reached",
      required,
    );
  }
  return billing;
}

/** Converts a BillingAccessError into a JSON response for route handlers. */
export function billingErrorResponse(error: unknown): Response | null {
  if (error instanceof BillingAccessError) {
    return Response.json(
      { error: error.message, code: error.code, requiredPlan: error.requiredPlan },
      { status: error.status },
    );
  }
  return null;
}
