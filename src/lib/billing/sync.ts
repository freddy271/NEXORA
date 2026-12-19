import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "./stripe";
import { mapSubscription, type WorkspaceSubscriptionRow } from "./map-subscription";
import { shouldApplySubscription } from "./sync-rules";

/**
 * Fetches the latest state of a subscription from Stripe and writes it to
 * public.workspace_subscriptions. Always re-reading from Stripe (rather than
 * trusting the event payload) makes this idempotent and safe against webhooks
 * arriving out of order or more than once.
 */
export async function syncSubscription(subscriptionId: string): Promise<WorkspaceSubscriptionRow | null> {
  const stripe = getStripe();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const workspaceId = await resolveWorkspaceId(subscription);
  if (!workspaceId) {
    // Not one of ours (for example a subscription created by hand in the dashboard).
    console.warn(`[billing] No workspace for subscription ${subscription.id}; skipping.`);
    return null;
  }

  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from("workspace_subscriptions")
    .select("stripe_subscription_id, status")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (readError) throw readError;

  if (!shouldApplySubscription(existing, subscription)) {
    return null;
  }

  const row = mapSubscription(subscription, workspaceId);
  const { error } = await admin.from("workspace_subscriptions").upsert(row, { onConflict: "workspace_id" });
  if (error) throw error;
  return row;
}

/**
 * Syncs the subscription created by a Checkout Session, after checking the
 * session belongs to the given workspace. Used on the success redirect so the
 * UI updates even if the webhook hasn't arrived yet.
 */
export async function syncCheckoutSession(sessionId: string, workspaceId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== workspaceId || session.mode !== "subscription") return null;
  const subscriptionId = idOf(session.subscription);
  return subscriptionId ? syncSubscription(subscriptionId) : null;
}

async function resolveWorkspaceId(subscription: Stripe.Subscription): Promise<string | null> {
  // The customer is the strongest link: we create it per workspace and store it.
  const customerId = idOf(subscription.customer);
  if (customerId) {
    const { data, error } = await createAdminClient()
      .from("workspace_subscriptions")
      .select("workspace_id")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    if (error) throw error;
    if (data) return data.workspace_id as string;
  }
  // Fallback: metadata we set server-side on the subscription at Checkout.
  return subscription.metadata?.workspace_id ?? null;
}

export function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}
