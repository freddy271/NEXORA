import { ArrowLeft, Briefcase, Building2, Mail, Megaphone, Phone, StickyNote, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ActivityTimeline } from "@/features/crm/components/activity-timeline";
import { ContactActions } from "@/features/crm/components/record-actions";
import { RelatedDeals } from "@/features/crm/components/related-panels";
import { getContact, listActivities, listDealStages, listDeals } from "@/features/crm/queries";
import { DetailItem, DetailList, Section } from "@/features/shared/components/detail";
import { memberName } from "@/features/shared/components/member-avatar";
import { OptionBadge } from "@/features/shared/components/option-badge";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { fullName, initials } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { LIFECYCLE_STAGE } from "@/features/shared/options";
import { idSchema } from "@/features/shared/validation";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { listTasks } from "@/features/tasks/queries";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="crm" page={{ title: "CRM", description: "Customers, leads and your sales pipeline." }}>
        <ContactPageContent params={params} />
      </PlanGate>
    </Suspense>
  );
}

async function ContactPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const ctx = await getModuleContext();
  const contact = await getContact(ctx, id);
  if (!contact) notFound();

  const [tasks, deals, stages, activities, lookups] = await Promise.all([
    listTasks(ctx, { contactId: id }),
    listDeals(ctx, { contactId: id }),
    listDealStages(ctx),
    listActivities(ctx, { contactId: id }),
    getLookups(ctx),
  ]);
  const editable = canWrite(ctx.role);
  const name = fullName(contact.first_name, contact.last_name);
  const company = contact.company_id ? lookups.companies.find((c) => c.id === contact.company_id) : undefined;
  const owner = contact.owner_id ? lookups.members.find((m) => m.user_id === contact.owner_id) : undefined;

  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href="/crm?tab=contacts">
            <ArrowLeft /> Contacts
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="size-12">
            <AvatarFallback className="text-base font-medium">{initials(name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight">{name}</h1>
              <OptionBadge option={LIFECYCLE_STAGE.get(contact.lifecycle_stage)} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[contact.job_title, company?.name].filter(Boolean).join(" at ") || "No title or company"}
            </p>
          </div>
          {editable ? (
            <div className="flex gap-2">
              <ContactActions contact={contact} lookups={lookups} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-6">
          <DetailList>
            <DetailItem icon={Mail} label="Email">
              {contact.email ? (
                <a href={`mailto:${contact.email}`} className="hover:underline">
                  {contact.email}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Phone} label="Phone">
              {contact.phone ? (
                <a href={`tel:${contact.phone}`} className="hover:underline">
                  {contact.phone}
                </a>
              ) : null}
            </DetailItem>
            <DetailItem icon={Building2} label="Company">
              {company ? (
                <Link href={`/crm/companies/${company.id}`} className="hover:underline">
                  {company.name}
                </Link>
              ) : null}
            </DetailItem>
            <DetailItem icon={Briefcase} label="Job title">
              {contact.job_title}
            </DetailItem>
            <DetailItem icon={Megaphone} label="Source">
              {contact.source}
            </DetailItem>
            <DetailItem icon={UserRound} label="Owner">
              {owner ? memberName(owner) : null}
            </DetailItem>
            {contact.notes ? (
              <DetailItem icon={StickyNote} label="Notes">
                <span className="whitespace-pre-wrap">{contact.notes}</span>
              </DetailItem>
            ) : null}
          </DetailList>
          <RelatedDeals
            deals={deals}
            stages={stages}
            lookups={lookups}
            defaults={{ contact_id: contact.id, company_id: contact.company_id }}
            canEdit={editable}
          />
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          <Section title="Tasks" count={tasks.filter((t) => t.status !== "done" && t.status !== "cancelled").length}>
            <TasksView
              embedded
              tasks={tasks}
              lookups={lookups}
              canEdit={editable}
              currentUserId={ctx.userId}
              defaults={{ contact_id: contact.id, company_id: contact.company_id }}
              hideLinks={["contact"]}
            />
          </Section>
          <Section title="Activity">
            <ActivityTimeline
              activities={activities}
              link={{ contact_id: contact.id }}
              members={lookups.members}
              canEdit={editable}
            />
          </Section>
        </div>
      </div>
    </PageContainer>
  );
}
