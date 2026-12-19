/**
 * Pure entitlement logic: which plan a workspace effectively has, and what that
 * plan allows. No I/O here so it can be unit tested and reused on the client
 * for display. Enforcement always happens on the server (see ./server.ts).
 */
import { PLANS, isPlanId, type Feature, type PlanId, type PlanLimits } from "./plans";

/** Stripe's subscription statuses, as stored in workspace_subscriptions.status. */
export const SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "paused",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Shape of a public.workspace_subscriptions row (the fields gating needs). */
export type SubscriptionRecord = {
  plan: string;
  status: string | null;
  current_period_end: string | null;
};

/**
 * Statuses that keep paid access. `past_due` keeps access while Stripe retries
 * the payment (Smart Retries); once retries are exhausted Stripe moves the
 * subscription to `unpaid` or `canceled`, which drops the workspace to Free.
 */
const ACCESS_STATUSES = new Set<string>(["active", "trialing", "past_due"]);

export function effectivePlan(record: SubscriptionRecord | null | undefined): PlanId {
  if (!record || !isPlanId(record.plan) || record.plan === "free") return "free";
  if (!record.status || !ACCESS_STATUSES.has(record.status)) return "free";
  return record.plan;
}

export type Entitlements = {
  plan: PlanId;
  limits: PlanLimits;
  features: ReadonlySet<Feature>;
};

export function entitlementsFor(plan: PlanId): Entitlements {
  return { plan, limits: PLANS[plan].limits, features: new Set(PLANS[plan].features) };
}

export function hasFeature(plan: PlanId, feature: Feature): boolean {
  return PLANS[plan].features.includes(feature);
}

/** Lowest plan that includes a feature, for "Upgrade to X" prompts. */
export function minimumPlanFor(feature: Feature): PlanId {
  const order: PlanId[] = ["free", "pro", "business", "enterprise"];
  return order.find((p) => hasFeature(p, feature)) ?? "enterprise";
}

export function isWithinLimit(
  plan: PlanId,
  limit: keyof PlanLimits,
  /** Usage after the action you are about to allow. */
  nextUsage: number,
): boolean {
  const max = PLANS[plan].limits[limit];
  return max === null || nextUsage <= max;
}
