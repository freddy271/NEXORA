import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { ChoosePlanButton } from "./billing-actions";
import { PageContainer, PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { Button } from "@/components/ui/button";
import { hasFeature, minimumPlanFor } from "@/lib/billing/entitlements";
import { FEATURES, PLANS, type Feature } from "@/lib/billing/plans";
import { canManageBilling, getCurrentBilling } from "@/lib/billing/server";

/**
 * Renders `children` only when the active workspace's plan includes `feature`,
 * otherwise an upgrade prompt. This hides UI; server actions and route
 * handlers for the feature must still call requireFeature().
 */
type PlanGateProps = {
  feature: Feature;
  children: ReactNode;
  /** Render the prompt as a full module page with this title and description. */
  page?: { title: string; description?: string };
};

/**
 * The plan check reads the session, so it streams in behind Suspense; this
 * keeps navigations instant under Cache Components.
 */
export function PlanGate(props: PlanGateProps) {
  return (
    <Suspense fallback={props.page ? <PageSkeleton /> : null}>
      <PlanGateContent {...props} />
    </Suspense>
  );
}

async function PlanGateContent({ feature, children, page }: PlanGateProps) {
  const billing = await getCurrentBilling();
  if (hasFeature(billing.plan, feature)) return children;

  const required = minimumPlanFor(feature);
  const requiredPlan = PLANS[required];
  const canManage = canManageBilling(billing.role);

  const prompt = (
    <section className="rounded-xl border bg-card">
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-14 text-center sm:py-20">
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-xl border bg-background shadow-xs">
          <LockKeyhole className="size-5 text-muted-foreground" />
        </span>
        <h2 className="text-lg font-semibold tracking-tight">Available on {requiredPlan.name} and above</h2>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          {FEATURES[feature]} is not included in your {PLANS[billing.plan].name} plan.
          {canManage ? "" : " Ask a workspace owner or admin to upgrade."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {canManage && required !== "free" ? (
            <ChoosePlanButton plan={required}>Upgrade to {requiredPlan.name}</ChoosePlanButton>
          ) : null}
          <Button variant="outline" asChild>
            <Link href="/settings/billing">Compare plans</Link>
          </Button>
        </div>
      </div>
    </section>
  );

  if (!page) return prompt;
  return (
    <PageContainer>
      <PageHeader title={page.title} description={page.description} />
      {prompt}
    </PageContainer>
  );
}
