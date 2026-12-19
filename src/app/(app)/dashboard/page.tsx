import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { DashboardGrid } from "@/features/dashboard/components/dashboard-grid";
import { DashboardWelcome } from "@/features/dashboard/components/welcome";
import { getDashboardData, getDashboardLayout } from "@/features/dashboard/queries";
import { hasFeature } from "@/lib/billing/entitlements";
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
  const ctx = await getModuleContext();
  const [layout, data, lookups, billing] = await Promise.all([
    getDashboardLayout(ctx),
    getDashboardData(ctx),
    getLookups(ctx),
    getCurrentBilling(),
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
        hasInvoices={hasFeature(billing.plan, "invoices")}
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
