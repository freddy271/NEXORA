import type Stripe from "stripe";

const LIVE_STATUSES = new Set<string>(["active", "trialing", "past_due", "unpaid", "paused", "incomplete"]);

/**
 * Decides whether an incoming Stripe subscription should overwrite the
 * workspace's stored record. The one case to refuse: a late event for an old,
 * ended subscription must not clobber a different subscription that is live.
 */
export function shouldApplySubscription(
  existing: { stripe_subscription_id: string | null; status: string | null } | null,
  incoming: Pick<Stripe.Subscription, "id" | "status">,
): boolean {
  if (!existing?.stripe_subscription_id) return true;
  if (existing.stripe_subscription_id === incoming.id) return true;
  const incomingIsLive = LIVE_STATUSES.has(incoming.status);
  const existingIsLive = existing.status !== null && LIVE_STATUSES.has(existing.status);
  return incomingIsLive || !existingIsLive;
}
