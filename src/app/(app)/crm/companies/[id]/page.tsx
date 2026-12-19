import { ArrowLeft, Factory, Globe, MapPin, Phone, StickyNote, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { ActivityTimeline } from "@/features/crm/components/activity-timeline";
import { AttachmentsPanel } from "@/features/documents/components/attachments-panel";
import { listDocuments as listFiles } from "@/features/documents/queries";
import { CompanyActions } from "@/features/crm/components/record-actions";
import { RelatedContacts, RelatedDeals } from "@/features/crm/components/related-panels";
import { getCompany, listActivities, listContacts, listDealStages, listDeals } from "@/features/crm/queries";
import { CompanyFinancePanel } from "@/features/finance/components/company-finance-panel";
import { listDocuments, listPayments } from "@/features/finance/queries";
import { ProjectCard } from "@/features/projects/components/project-card";
import { listProjects } from "@/features/projects/queries";
import { DetailItem, DetailList, Section, Stat } from "@/features/shared/components/detail";
import { memberName } from "@/features/shared/components/member-avatar";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { formatCurrency } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { idSchema } from "@/features/shared/validation";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";
import { listTasks } from "@/features/tasks/queries";

export const metadata: Metadata = { title: "Company" };

export default function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="crm" page={{ title: "CRM", description: "Customers, leads and your sales pipeline." }}>
        <CompanyPageContent params={params} />
      </PlanGate>
    </Suspense>
  );
}

async function CompanyPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const ctx = await getModuleContext();
  const company = await getCompany(ctx, id);
  if (!company) notFound();

  const [contacts, deals, stages, projects, tasks, activities, files, lookups, invoices, estimates, payments, billing] = await Promise.all([
    listContacts(ctx, { companyId: id }),
    listDeals(ctx, { companyId: id }),
    listDealStages(ctx),
    listProjects(ctx, { companyId: id }),
    listTasks(ctx, { companyId: id }),
    listActivities(ctx, { companyId: id }),
    listFiles(ctx, { target: { field: "company_id", id } }),
    getLookups(ctx),
    listDocuments(ctx, "invoice", { companyId: id, limit: 50 }),
    listDocuments(ctx, "estimate", { companyId: id, limit: 50 }),
    listPayments(ctx, { companyId: id, limit: 500 }),
    getCurrentBilling(),
  ]);
  const editable = canWrite(ctx.role);
  const owner = company.owner_id ? lookups.members.find((m) => m.user_id === company.owner_id) : undefined;
  const stageMap = new Map(stages.map((s) => [s.id, s]));
  const open = deals.filter((d) => {
    const s = stageMap.get(d.stage_id);
    return s && !s.is_won && !s.is_lost;
  });
  const won = deals.filter((d) => stageMap.get(d.stage_id)?.is_won);
  const members = new Map(lookups.members.map((m) => [m.user_id, m]));

  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href="/crm?tab=companies">
            <ArrowLeft /> Companies
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border bg-muted/50 text-lg font-semibold text-muted-foreground">
            {company.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold tracking-tight">{company.name}</h1>
            <p className="text-sm text-muted-foreground">{company.industry ?? "No industry set"}</p>
          </div>
          {editable ? (
            <div className="flex gap-2">
              <CompanyActions company={company} lookups={lookups} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Contacts" value={contacts.length} />
        <Stat label="Open pipeline" value={formatCurrency(open.reduce((s, d) => s + d.value, 0))} hint={`${open.length} open deals`} />
        <Stat label="Won" value={formatCurrency(won.reduce((s, d) => s + d.value, 0))} hint={`${won.length} deals`} />
        <Stat
          label="Projects"
          value={projects.length}
          hint={`${projects.filter((p) => p.status === "active").length} active`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-6">
          <DetailList>
            <DetailItem icon={Globe} label="Website">
              {company.website ? (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {company.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Phone} label="Phone">
              {company.phone ? (
                <a href={`tel:${company.phone}`} className="hover:underline">
                  {company.phone}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Factory} label="Industry">
              {company.industry}
            </DetailItem>
            <DetailItem icon={MapPin} label="Address">
              {company.address}
            </DetailItem>
            <DetailItem icon={UserRound} label="Owner">
              {owner ? memberName(owner) : null}
            </DetailItem>
            {company.notes ? (
              <DetailItem icon={StickyNote} label="Notes">
                <span className="whitespace-pre-wrap">{company.notes}</span>
              </DetailItem>
            ) : null}
          </DetailList>
          <RelatedDeals deals={deals} stages={stages} lookups={lookups} defaults={{ company_id: company.id }} canEdit={editable} />
          <AttachmentsPanel target={{ field: "company_id", id: company.id }} initial={files} canEdit={editable} />
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          <RelatedContacts contacts={contacts} companyId={company.id} lookups={lookups} canEdit={editable} />
          <CompanyFinancePanel
            companyId={company.id}
            documents={[...invoices, ...estimates].sort((a, b) => b.issue_date.localeCompare(a.issue_date))}
            payments={payments}
            canCreate={editable && hasFeature(billing.plan, "invoices")}
          />
          {projects.length ? (
            <Section title="Projects" count={projects.length}>
              <div className="grid gap-3 md:grid-cols-2">
                {projects.map((p) => (
                  <ProjectCard key={p.id} project={p} owner={p.owner_id ? members.get(p.owner_id) : undefined} />
                ))}
              </div>
            </Section>
          ) : null}
          <Section title="Tasks" count={tasks.filter((t) => t.status !== "done" && t.status !== "cancelled").length}>
            <TasksView
              embedded
              tasks={tasks}
              lookups={lookups}
              canEdit={editable}
              currentUserId={ctx.userId}
              defaults={{ company_id: company.id }}
              hideLinks={["company"]}
            />
          </Section>
          <Section title="Activity">
            <ActivityTimeline
              activities={activities}
              link={{ company_id: company.id }}
              members={lookups.members}
              canEdit={editable}
            />
          </Section>
        </div>
      </div>
    </PageContainer>
  );
}
