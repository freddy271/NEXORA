import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/stripe";
import { idOf, syncSubscription } from "@/lib/billing/sync";


const SUBSCRIPTION_EVENTS = new Set<Stripe.Event.Type>([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.trial_will_end",
]);

/**
 * Stripe webhook. Verifies the signature against the raw body, then re-syncs
 * the affected subscription from Stripe. Returns 500 on failure so Stripe
 * retries; the sync is idempotent, so retries and duplicates are safe.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("[billing] STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      const subscriptionId = session.mode === "subscription" ? idOf(session.subscription) : null;
      if (subscriptionId) await syncSubscription(subscriptionId);
    } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
      await syncSubscription((event.data.object as Stripe.Subscription).id);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error(`[billing] webhook ${event.type} (${event.id}) failed`, error);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
