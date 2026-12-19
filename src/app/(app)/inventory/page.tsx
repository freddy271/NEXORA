import type { Metadata } from "next";
import { Suspense } from "react";

import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer, PageHeader } from "@/components/page-header";
import { findNavItem } from "@/config/navigation";
import { InventoryView, type InventoryTab } from "@/features/inventory/components/inventory-view";
import { listLocations, listMovements, listProductsWithStock } from "@/features/inventory/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";

const item = findNavItem("/inventory");

export const metadata: Metadata = { title: item.title };

const TABS: InventoryTab[] = ["products", "movements", "suppliers", "locations"];

type SearchParams = Promise<{ tab?: string; filter?: string }>;

export default function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="inventory" page={{ title: item.title, description: item.description }}>
        <InventoryContent searchParams={searchParams} />
      </PlanGate>
    </Suspense>
  );
}

async function InventoryContent({ searchParams }: { searchParams: SearchParams }) {
  const [{ tab, filter }, ctx, billing] = await Promise.all([searchParams, getModuleContext(), getCurrentBilling()]);
  const [products, locations, movements, lookups] = await Promise.all([
    listProductsWithStock(ctx),
    listLocations(ctx),
    listMovements(ctx, { limit: 200 }),
    getLookups(ctx),
  ]);

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader title={item.title} description={item.description} />
      <InventoryView
        initialTab={TABS.includes(tab as InventoryTab) ? (tab as InventoryTab) : "products"}
        initialFilter={filter === "reorder" ? "reorder" : "all"}
        products={products}
        locations={locations}
        movements={movements}
        lookups={lookups}
        canEdit={canWrite(ctx.role)}
        hasCrm={hasFeature(billing.plan, "crm")}
      />
    </PageContainer>
  );
}
