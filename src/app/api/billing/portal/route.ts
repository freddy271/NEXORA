import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentWorkspace } from "@/lib/workspace/server";
import { canManageBilling } from "@/lib/billing/server";
import { getStripe, isStripeConfigured } from "@/lib/billing/stripe";
import { appUrl } from "@/lib/billing/urls";


/**
 * POST { flow?: "cancel" } → { url }
 * Opens the Stripe customer portal for the active workspace: payment methods,
 * invoices, plan changes and cancellation.
 */
export async function POST(request: NextRequest) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Billing is not configured on this server." }, { status: 503 });
  }
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Sign in to manage billing." }, { status: 401 });
  }
  const current = await getCurrentWorkspace();
  if (!canManageBilling(current.role)) {
    return NextResponse.json({ error: "Only workspace owners and admins can manage billing." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { flow?: unknown } | null;
  const flow = body?.flow === "cancel" ? "cancel" : null;

  try {
    const { data: record, error } = await createAdminClient()
      .from("workspace_subscriptions")
      .select("stripe_customer_id, stripe_subscription_id")
      .eq("workspace_id", current.workspace.id)
      .maybeSingle();
    if (error) throw error;
    if (!record?.stripe_customer_id) {
      return NextResponse.json({ error: "This workspace has no billing account yet." }, { status: 404 });
    }

    const returnUrl = appUrl("/settings/billing?portal=return");
    const session = await getStripe().billingPortal.sessions.create({
      customer: record.stripe_customer_id,
      return_url: returnUrl,
      ...(process.env.STRIPE_PORTAL_CONFIGURATION_ID
        ? { configuration: process.env.STRIPE_PORTAL_CONFIGURATION_ID }
        : {}),
      ...(flow === "cancel" && record.stripe_subscription_id
        ? {
            flow_data: {
              type: "subscription_cancel" as const,
              subscription_cancel: { subscription: record.stripe_subscription_id },
              after_completion: { type: "redirect" as const, redirect: { return_url: returnUrl } },
            },
          }
        : {}),
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[billing] portal failed", error);
    return NextResponse.json({ error: "Couldn't open the billing portal. Please try again." }, { status: 500 });
  }
}
