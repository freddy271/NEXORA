import { ArrowLeft, CircleAlert, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ChoosePlanButton, ManageBillingButton } from "@/components/billing/billing-actions";
import { PlanGrid } from "@/components/billing/plan-grid";
import { PageContainer, PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { effectivePlan, hasFeature, minimumPlanFor } from "@/lib/billing/entitlements";
import { FEATURES, PLANS, formatPrice, isPaidPlanId, planRank, type Feature, type Plan, type PlanId } from "@/lib/billing/plans";
import { canManageBilling, getCurrentBilling, readWorkspaceSubscription, type WorkspaceSubscription } from "@/lib/billing/server";
import { isStripeConfigured } from "@/lib/billing/stripe";
import { syncCheckoutSession, syncSubscription } from "@/lib/billing/sync";

export const metadata: Metadata = { title: "Billing" };

const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Payment overdue",
  unpaid: "Unpaid",
  canceled: "Canceled",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
};

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default function BillingPage({ searchParams }: PageProps<"/settings/billing">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

async function Billing({ searchParams }: Pick<PageProps<"/settings/billing">, "searchParams">) {
  const params = await searchParams;
  const initial = await getCurrentBilling();
  const stripeReady = isStripeConfigured();

  // Returning from Stripe: sync now so the page is correct even if the webhook is still in flight.
  let synced = false;
  if (stripeReady) {
    try {
      if (params.checkout === "success" && typeof params.session_id === "string") {
        synced = Boolean(await syncCheckoutSession(params.session_id, initial.workspace.id));
      } else if (params.portal === "return" && initial.subscription?.stripe_subscription_id) {
        synced = Boolean(await syncSubscription(initial.subscription.stripe_subscription_id));
      }
    } catch (error) {
      console.error("[billing] sync on return failed", error);
    }
  }

  // Re-read after a sync (getCurrentBilling is memoized per request).
  const subscription = synced
    ? await readWorkspaceSubscription(initial.workspace.id)
    : initial.subscription;
  const plan = effectivePlan(subscription);
  const canManage = canManageBilling(initial.role);

  return (
    <PageContainer>
      <div className="space-y-3">
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" asChild>
          <Link href="/settings">
            <ArrowLeft />
            Settings
          </Link>
        </Button>
        <PageHeader
          title="Plan & billing"
          description={`Subscription for ${initial.workspace.name}. Billing is per workspace.`}
          actions={
            canManage && stripeReady && subscription?.stripe_customer_id ? (
              <ManageBillingButton variant="outline">Manage billing</ManageBillingButton>
            ) : null
          }
        />
      </div>

      {!stripeReady ? (
        <Alert>
          <CircleAlert />
          <AlertTitle>Billing isn&apos;t configured yet</AlertTitle>
          <AlertDescription>
            Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in .env.local, then run pnpm stripe:setup. See the README.
          </AlertDescription>
        </Alert>
      ) : null}
      <ReturnNotice checkout={params.checkout} plan={plan} />
      {canManage && stripeReady && isPaidPlanId(params.plan) && params.plan !== plan && !params.checkout ? (
        <Alert>
          <CircleCheck />
          <AlertTitle>Continue with {PLANS[params.plan].name}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {formatPrice(PLANS[params.plan].priceCents)} per month for {initial.workspace.name}.
            </span>
            <ChoosePlanButton plan={params.plan} size="sm">
              {plan === "free" ? "Continue to checkout" : `Switch to ${PLANS[params.plan].name}`}
            </ChoosePlanButton>
          </AlertDescription>
        </Alert>
      ) : null}
      <StatusNotice subscription={subscription} />

      <CurrentPlanCard plan={PLANS[plan]} subscription={subscription} canManage={canManage && stripeReady} />

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold">Plans</h2>
          <p className="text-sm text-muted-foreground">
            {canManage
              ? "Upgrades take effect immediately and are prorated. Downgrades are prorated as credit."
              : "Only workspace owners and admins can change the plan."}
          </p>
        </div>
        <PlanGrid
          currentPlan={plan}
          renderAction={(p) => (
            <PlanAction
              target={p}
              current={plan}
              canManage={canManage && stripeReady}
              hasSubscription={Boolean(subscription?.stripe_subscription_id) && plan !== "free"}
              cancelScheduled={Boolean(subscription?.cancel_at_period_end)}
            />
          )}
        />
      </section>

      <FeatureAccess plan={plan} />
    </PageContainer>
  );
}

function PlanAction({
  target,
  current,
  canManage,
  hasSubscription,
  cancelScheduled,
}: {
  target: Plan;
  current: PlanId;
  canManage: boolean;
  hasSubscription: boolean;
  cancelScheduled: boolean;
}) {
  if (target.id === current) {
    return (
      <Button variant="outline" className="w-full" disabled>
        Current plan
      </Button>
    );
  }
  if (!canManage) {
    return (
      <Button variant="outline" className="w-full" disabled>
        {planRank(target.id) > planRank(current) ? "Upgrade" : "Downgrade"}
      </Button>
    );
  }
  if (target.id === "free") {
    return (
      <ManageBillingButton flow="cancel" variant="outline" className="w-full" disabled={!hasSubscription || cancelScheduled}>
        {cancelScheduled ? "Cancellation scheduled" : "Downgrade to Free"}
      </ManageBillingButton>
    );
  }
  const upgrade = planRank(target.id) > planRank(current);
  return (
    <ChoosePlanButton plan={target.id} variant={upgrade ? "default" : "outline"} className="w-full">
      {upgrade ? `Upgrade to ${target.name}` : `Switch to ${target.name}`}
    </ChoosePlanButton>
  );
}

function CurrentPlanCard({
  plan,
  subscription,
  canManage,
}: {
  plan: Plan;
  subscription: WorkspaceSubscription | null;
  canManage: boolean;
}) {
  const periodEnd = subscription?.current_period_end ? dateFormat.format(new Date(subscription.current_period_end)) : null;
  const paid = plan.id !== "free";
  return (
    <Card>
      <CardHeader>
        <CardDescription>Current plan</CardDescription>
        <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
          {plan.name}
          {paid && subscription?.status ? (
            <Badge variant={subscription.status === "active" || subscription.status === "trialing" ? "secondary" : "destructive"} className="font-normal">
              {STATUS_LABELS[subscription.status] ?? subscription.status}
            </Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1 text-muted-foreground">
          <p>
            <span className="font-medium text-foreground tabular-nums">{formatPrice(plan.priceCents)}</span> per month
          </p>
          {paid && periodEnd ? (
            <p>{subscription?.cancel_at_period_end ? `Access ends on ${periodEnd}.` : `Renews on ${periodEnd}.`}</p>
          ) : null}
          {!paid ? <p>Upgrade to unlock CRM, invoices, inventory, the AI assistant and more.</p> : null}
        </div>
        {canManage && paid && subscription?.cancel_at_period_end ? (
          <ManageBillingButton size="sm">Resume subscription</ManageBillingButton>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ReturnNotice({ checkout, plan }: { checkout?: string | string[]; plan: PlanId }) {
  if (checkout === "success") {
    return plan === "free" ? (
      <Alert>
        <CircleAlert />
        <AlertTitle>Payment received, finishing setup</AlertTitle>
        <AlertDescription>Your plan will update in a few seconds. Refresh this page if it doesn&apos;t.</AlertDescription>
      </Alert>
    ) : (
      <Alert>
        <CircleCheck />
        <AlertTitle>You&apos;re on {PLANS[plan].name}</AlertTitle>
        <AlertDescription>Thanks for subscribing. New features are unlocked for everyone in this workspace.</AlertDescription>
      </Alert>
    );
  }
  if (checkout === "canceled") {
    return (
      <Alert>
        <CircleAlert />
        <AlertTitle>Checkout canceled</AlertTitle>
        <AlertDescription>No charge was made. You can pick a plan whenever you&apos;re ready.</AlertDescription>
      </Alert>
    );
  }
  return null;
}

function StatusNotice({ subscription }: { subscription: WorkspaceSubscription | null }) {
  if (subscription?.status === "past_due") {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Your last payment failed</AlertTitle>
        <AlertDescription>
          Paid features stay on while we retry the payment. Update your payment method under Manage billing to avoid losing access.
        </AlertDescription>
      </Alert>
    );
  }
  if (subscription?.status === "unpaid" || subscription?.status === "paused") {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Paid features are paused</AlertTitle>
        <AlertDescription>We couldn&apos;t collect payment. Update your payment method under Manage billing to restore access.</AlertDescription>
      </Alert>
    );
  }
  return null;
}

function FeatureAccess({ plan }: { plan: PlanId }) {
  const features = Object.keys(FEATURES) as Feature[];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Feature access</CardTitle>
        <CardDescription>What this workspace can use on the {PLANS[plan].name} plan.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          {features.map((feature) => {
            const included = hasFeature(plan, feature);
            return (
              <li key={feature} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className={included ? "" : "text-muted-foreground"}>{FEATURES[feature]}</span>
                {included ? (
                  <Badge variant="secondary" className="gap-1 font-normal">
                    <CircleCheck className="size-3" />
                    Included
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">{PLANS[minimumPlanFor(feature)].name} and above</span>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
