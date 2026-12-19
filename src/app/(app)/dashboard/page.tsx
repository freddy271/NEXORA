import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { DashboardGrid } from "@/features/dashboard/components/dashboard-grid";
import { DashboardWelcome } from "@/features/dashboard/components/welcome";
import { getDashboardData, getDashboardLayout } from "@/features/dashboard/queries";
import { hasFeature } from "@/lib/billing/entitlements";
import { PLANS } from "@/lib/billing/plans";
import { getCurrentBilling } from "@/lib/billing/server";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardPageContent />
    </Suspense>
  );
}

async function DashboardPageContent() {
  const [ctx, billing] = await Promise.all([getModuleContext(), getCurrentBilling()]);
  const enabledFeatures = PLANS[billing.plan].features;
  const [layout, data, lookups] = await Promise.all([
    getDashboardLayout(ctx),
    getDashboardData(ctx, {
      inventory: hasFeature(billing.plan, "inventory"),
      team: hasFeature(billing.plan, "team"),
    }),
    getLookups(ctx),
  ]);

  return (
    <PageContainer className="max-w-7xl">
      {data.isEmpty ? <DashboardWelcome /> : null}
      <DashboardGrid
        initialLayout={layout}
        data={data}
        lookups={lookups}
        canEdit={canWrite(ctx.role)}
        hasCrm={hasFeature(billing.plan, "crm")}
        enabledFeatures={enabledFeatures}
        headerSlot={
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-sm text-muted-foreground">{ctx.workspace.name} at a glance</p>
          </div>
        }
      />
    </PageContainer>
  );
}
