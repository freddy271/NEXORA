import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentWorkspace } from "@/lib/workspace/server";
import { canManageBilling } from "@/lib/billing/server";
import { getStripe, isStripeConfigured } from "@/lib/billing/stripe";
import { getPriceId } from "@/lib/billing/prices";
import { isPaidPlanId, PLANS } from "@/lib/billing/plans";
import { appUrl } from "@/lib/billing/urls";


/** Statuses where the workspace still has a subscription that should be changed, not duplicated. */
const ONGOING = new Set(["active", "trialing", "past_due", "unpaid", "paused"]);

/**
 * POST { plan } → { url }
 * New subscribers get a Stripe Checkout URL. Workspaces that already subscribe
 * get a billing portal URL that confirms the plan change (with proration).
 */
export async function POST(request: NextRequest) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Billing is not configured on this server." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { plan?: unknown } | null;
  const plan = body?.plan;
  if (!isPaidPlanId(plan)) {
    return NextResponse.json({ error: "Choose a valid paid plan." }, { status: 400 });
  }

  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Sign in to manage billing." }, { status: 401 });
  }
  const current = await getCurrentWorkspace();
  const { user } = current;
  if (!canManageBilling(current.role)) {
    return NextResponse.json({ error: "Only workspace owners and admins can manage billing." }, { status: 403 });
  }

  const workspaceId = current.workspace.id;
  const stripe = getStripe();
  const admin = createAdminClient();

  try {
    const priceId = await getPriceId(plan);
    const { data: record, error } = await admin
      .from("workspace_subscriptions")
      .select("stripe_customer_id, stripe_subscription_id, status, plan")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error) throw error;

    // Existing subscriber: change plan through the portal's confirm flow.
    if (record?.stripe_subscription_id && record.stripe_customer_id && record.status && ONGOING.has(record.status)) {
      if (record.plan === plan) {
        return NextResponse.json({ error: `You're already on the ${PLANS[plan].name} plan.` }, { status: 409 });
      }
      const subscription = await stripe.subscriptions.retrieve(record.stripe_subscription_id);
      const item = subscription.items.data[0];
      if (!item) throw new Error(`Subscription ${subscription.id} has no items.`);
      const portal = await stripe.billingPortal.sessions.create({
        customer: record.stripe_customer_id,
        return_url: appUrl("/settings/billing?portal=return"),
        ...(process.env.STRIPE_PORTAL_CONFIGURATION_ID
          ? { configuration: process.env.STRIPE_PORTAL_CONFIGURATION_ID }
          : {}),
        flow_data: {
          type: "subscription_update_confirm",
          subscription_update_confirm: {
            subscription: subscription.id,
            items: [{ id: item.id, price: priceId, quantity: 1 }],
          },
          after_completion: {
            type: "redirect",
            redirect: { return_url: appUrl("/settings/billing?portal=return") },
          },
        },
      });
      return NextResponse.json({ url: portal.url });
    }

    // New subscriber: make sure the workspace has a Stripe customer.
    let customerId = record?.stripe_customer_id ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create(
        {
          name: current.workspace.name,
          email: user.email || undefined,
          metadata: { workspace_id: workspaceId },
        },
        // Concurrent clicks reuse the same customer instead of creating two.
        { idempotencyKey: `nexora-customer-${workspaceId}` },
      );
      customerId = customer.id;
      const { error: upsertError } = await admin
        .from("workspace_subscriptions")
        .upsert({ workspace_id: workspaceId, stripe_customer_id: customerId }, { onConflict: "workspace_id" });
      if (upsertError) throw upsertError;
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: workspaceId,
      line_items: [{ price: priceId, quantity: 1 }],
      allow_promotion_codes: true,
      metadata: { workspace_id: workspaceId },
      subscription_data: { metadata: { workspace_id: workspaceId } },
      success_url: appUrl("/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}"),
      cancel_url: appUrl("/settings/billing?checkout=canceled"),
    });
    if (!session.url) throw new Error("Stripe did not return a Checkout URL.");
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[billing] checkout failed", error);
    return NextResponse.json({ error: "Couldn't start checkout. Please try again." }, { status: 500 });
  }
}
