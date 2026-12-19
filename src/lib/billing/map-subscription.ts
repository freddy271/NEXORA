/**
 * Maps a Stripe Subscription to a public.workspace_subscriptions row.
 * Pure function so it can be unit tested without Stripe or Supabase.
 */
import type Stripe from "stripe";
import { SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "./entitlements";
import { planFromLookupKey, type PlanId } from "./plans";

export type WorkspaceSubscriptionRow = {
  workspace_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  stripe_price_id: string | null;
  plan: PlanId;
  status: SubscriptionStatus;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  trial_end: string | null;
  updated_at: string;
};

const toIso = (unix: number | null | undefined) =>
  typeof unix === "number" ? new Date(unix * 1000).toISOString() : null;

export function mapSubscription(
  subscription: Stripe.Subscription,
  workspaceId: string,
  now: Date = new Date(),
): WorkspaceSubscriptionRow {
  const item = subscription.items.data[0];
  const price = item?.price;
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

  // A price we don't recognise must never grant paid access.
  const plan: PlanId = planFromLookupKey(price?.lookup_key) ?? "free";

  return {
    workspace_id: workspaceId,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
    stripe_price_id: price?.id ?? null,
    plan,
    status: toStatus(subscription.status),
    // Since API version 2025-03-31 the billing period lives on the item.
    current_period_end: toIso(item?.current_period_end),
    cancel_at_period_end: subscription.cancel_at_period_end,
    cancel_at: toIso(subscription.cancel_at),
    trial_end: toIso(subscription.trial_end),
    updated_at: now.toISOString(),
  };
}

/** Unknown future statuses fail closed (no paid access) instead of breaking the sync. */
function toStatus(status: string): SubscriptionStatus {
  return (SUBSCRIPTION_STATUSES as readonly string[]).includes(status) ? (status as SubscriptionStatus) : "incomplete";
}
