import type { Metadata } from "next";
import { Suspense } from "react";

import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer, PageHeader } from "@/components/page-header";
import { CrmView, type CrmTab } from "@/features/crm/components/crm-view";
import { listCompanies, listContacts, listDealStages, listDeals } from "@/features/crm/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";

export const metadata: Metadata = { title: "CRM" };

const TABS: CrmTab[] = ["contacts", "companies", "pipeline"];

export default function CrmPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="crm" page={{ title: "CRM", description: "Customers, leads and your sales pipeline." }}>
        <CrmContent searchParams={searchParams} />
      </PlanGate>
    </Suspense>
  );
}

async function CrmContent({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, ctx] = await Promise.all([searchParams, getModuleContext()]);
  const [contacts, companies, stages, deals, lookups] = await Promise.all([
    listContacts(ctx),
    listCompanies(ctx),
    listDealStages(ctx),
    listDeals(ctx),
    getLookups(ctx),
  ]);

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader title="CRM" description="Customers, leads and your sales pipeline." />
      <CrmView
        initialTab={TABS.includes(tab as CrmTab) ? (tab as CrmTab) : "contacts"}
        contacts={contacts}
        companies={companies}
        stages={stages}
        deals={deals}
        lookups={lookups}
        canEdit={canWrite(ctx.role)}
      />
    </PageContainer>
  );
}
