"use client";

import { Building2, Handshake, Plus, Search, SearchX, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { EmptyState } from "../../shared/components/empty-state";
import { OptionSelect } from "../../shared/components/option-select";
import { formatCurrency, fullName } from "../../shared/format";
import { LIFECYCLE_STAGE } from "../../shared/options";
import type { Company, Contact, Deal, DealStage, Lookups } from "../../shared/types";
import { deleteCompany, deleteContact, deleteDeal, moveDeal } from "../actions";
import { CompaniesTable, type CompanyStats } from "./companies-table";
import { CompanyFormDialog } from "./company-form-dialog";
import { ContactFormDialog } from "./contact-form-dialog";
import { ContactsTable } from "./contacts-table";
import { DealFormDialog } from "./deal-form-dialog";
import { PipelineBoard } from "./pipeline-board";

export type CrmTab = "contacts" | "companies" | "pipeline";

type Deleting =
  | { kind: "contact"; item: Contact }
  | { kind: "company"; item: Company }
  | { kind: "deal"; item: Deal }
  | null;

export function CrmView({
  initialTab,
  contacts,
  companies,
  stages,
  deals: initialDeals,
  lookups,
  canEdit,
}: {
  initialTab: CrmTab;
  contacts: Contact[];
  companies: Company[];
  stages: DealStage[];
  deals: Deal[];
  lookups: Lookups;
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<CrmTab>(initialTab);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string | null>(null);
  const [deals, setDeals] = useState(initialDeals);
  const [synced, setSynced] = useState(initialDeals);
  if (initialDeals !== synced) {
    setSynced(initialDeals);
    setDeals(initialDeals);
  }

  const [contactDialog, setContactDialog] = useState<{ open: boolean; item: Contact | null }>({ open: false, item: null });
  const [companyDialog, setCompanyDialog] = useState<{ open: boolean; item: Company | null }>({ open: false, item: null });
  const [dealDialog, setDealDialog] = useState<{ open: boolean; item: Deal | null; stageId?: string }>({
    open: false,
    item: null,
  });
  const [deleting, setDeleting] = useState<Deleting>(null);

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const memberMap = useMemo(() => new Map(lookups.members.map((m) => [m.user_id, m])), [lookups.members]);
  const stageMap = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  const companyStats = useMemo(() => {
    const stats = new Map<string, CompanyStats>();
    const get = (id: string) => {
      if (!stats.has(id)) stats.set(id, { contacts: 0, openDeals: 0, pipelineValue: 0 });
      return stats.get(id)!;
    };
    for (const c of contacts) if (c.company_id) get(c.company_id).contacts += 1;
    for (const d of deals) {
      const stage = stageMap.get(d.stage_id);
      if (d.company_id && stage && !stage.is_won && !stage.is_lost) {
        const s = get(d.company_id);
        s.openDeals += 1;
        s.pipelineValue += d.value;
      }
    }
    return stats;
  }, [contacts, deals, stageMap]);

  const q = search.trim().toLowerCase();
  const filteredContacts = useMemo(
    () =>
      contacts.filter((c) => {
        if (stageFilter && c.lifecycle_stage !== stageFilter) return false;
        if (!q) return true;
        const company = c.company_id ? companyMap.get(c.company_id)?.name : "";
        return [fullName(c.first_name, c.last_name), c.email, c.job_title, company]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q));
      }),
    [contacts, q, stageFilter, companyMap],
  );
  const filteredCompanies = useMemo(
    () =>
      companies.filter(
        (c) => !q || [c.name, c.industry, c.domain, c.website].filter(Boolean).some((v) => v!.toLowerCase().includes(q)),
      ),
    [companies, q],
  );
  const filteredDeals = useMemo(
    () =>
      deals.filter((d) => {
        if (!q) return true;
        const company = d.company_id ? companyMap.get(d.company_id)?.name : "";
        return [d.title, company].filter(Boolean).some((v) => v!.toLowerCase().includes(q));
      }),
    [deals, q, companyMap],
  );

  const openPipeline = useMemo(
    () =>
      deals.reduce((sum, d) => {
        const s = stageMap.get(d.stage_id);
        return s && !s.is_won && !s.is_lost ? sum + d.value : sum;
      }, 0),
    [deals, stageMap],
  );

  function changeTab(next: CrmTab) {
    setTab(next);
    setSearch("");
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  async function onMoveDeal(deal: Deal, stageId: string, position: number) {
    const previous = { stage_id: deal.stage_id, position: deal.position };
    setDeals((ds) => ds.map((d) => (d.id === deal.id ? { ...d, stage_id: stageId, position } : d)));
    const result = await moveDeal({ id: deal.id, stage_id: stageId, position });
    if (!result.ok) {
      setDeals((ds) => ds.map((d) => (d.id === deal.id ? { ...d, ...previous } : d)));
      toast.error(result.error);
    } else {
      const stage = stageMap.get(stageId);
      if (stage?.is_won && previous.stage_id !== stageId) toast.success(`Deal won: ${deal.title}`);
    }
  }

  const tabs = [
    { value: "contacts" as const, label: "Contacts", icon: Users, count: contacts.length },
    { value: "companies" as const, label: "Companies", icon: Building2, count: companies.length },
    { value: "pipeline" as const, label: "Pipeline", icon: Handshake, count: deals.length },
  ];

  const newButton =
    tab === "contacts" ? (
      <Button onClick={() => setContactDialog({ open: true, item: null })}>
        <Plus /> New contact
      </Button>
    ) : tab === "companies" ? (
      <Button onClick={() => setCompanyDialog({ open: true, item: null })}>
        <Plus /> New company
      </Button>
    ) : (
      <Button onClick={() => setDealDialog({ open: true, item: null })} disabled={!stages.length}>
        <Plus /> New deal
      </Button>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border p-0.5" role="tablist" aria-label="CRM sections">
          {tabs.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => changeTab(t.value)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                tab === t.value && "bg-muted text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
              <span className="text-xs tabular-nums opacity-70">{t.count}</span>
            </button>
          ))}
        </div>
        {tab === "pipeline" && deals.length ? (
          <span className="text-sm text-muted-foreground">
            Open pipeline <span className="font-medium text-foreground tabular-nums">{formatCurrency(openPipeline)}</span>
          </span>
        ) : null}
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {tab === "contacts" ? (
            <OptionSelect
              className="w-36"
              nullable
              noneLabel="All stages"
              placeholder="All stages"
              value={stageFilter}
              onChange={setStageFilter}
              options={LIFECYCLE_STAGE.options}
            />
          ) : null}
          <div className="relative flex-1 sm:w-60 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${tab}`}
              aria-label={`Search ${tab}`}
              className="pl-8"
            />
          </div>
          {canEdit ? newButton : null}
        </div>
      </div>

      {tab === "contacts" ? (
        contacts.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No contacts yet"
            description="Add the people you sell to and work with. Their tasks, deals and conversations will collect in one place."
            action={canEdit ? newButton : null}
          />
        ) : filteredContacts.length === 0 ? (
          <EmptyState icon={SearchX} compact title="No matching contacts" description="Try a different search or stage." />
        ) : (
          <ContactsTable
            contacts={filteredContacts}
            companies={companyMap}
            members={memberMap}
            canEdit={canEdit}
            onEdit={(c) => setContactDialog({ open: true, item: c })}
            onDelete={(c) => setDeleting({ kind: "contact", item: c })}
          />
        )
      ) : tab === "companies" ? (
        companies.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No companies yet"
            description="Companies are your clients and accounts. Link contacts, deals and projects to them."
            action={canEdit ? newButton : null}
          />
        ) : filteredCompanies.length === 0 ? (
          <EmptyState icon={SearchX} compact title="No matching companies" description="Try a different search." />
        ) : (
          <CompaniesTable
            companies={filteredCompanies}
            stats={companyStats}
            members={memberMap}
            canEdit={canEdit}
            onEdit={(c) => setCompanyDialog({ open: true, item: c })}
            onDelete={(c) => setDeleting({ kind: "company", item: c })}
          />
        )
      ) : stages.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No pipeline stages"
          description="This workspace has no deal stages. Ask a workspace admin to set up the sales pipeline."
        />
      ) : (
        <PipelineBoard
          stages={stages}
          deals={filteredDeals}
          companies={companyMap}
          members={memberMap}
          canEdit={canEdit}
          onOpen={(d) => canEdit && setDealDialog({ open: true, item: d })}
          onAdd={(stageId) => setDealDialog({ open: true, item: null, stageId })}
          onMove={onMoveDeal}
        />
      )}

      <ContactFormDialog
        open={contactDialog.open}
        onOpenChange={(open) => setContactDialog((s) => ({ ...s, open }))}
        contact={contactDialog.item}
        lookups={lookups}
      />
      <CompanyFormDialog
        open={companyDialog.open}
        onOpenChange={(open) => setCompanyDialog((s) => ({ ...s, open }))}
        company={companyDialog.item}
        lookups={lookups}
      />
      <DealFormDialog
        open={dealDialog.open}
        onOpenChange={(open) => setDealDialog((s) => ({ ...s, open }))}
        deal={dealDialog.item}
        stages={stages}
        lookups={lookups}
        defaults={{ stage_id: dealDialog.stageId }}
        onSaved={(saved) =>
          setDeals((ds) => (ds.some((d) => d.id === saved.id) ? ds.map((d) => (d.id === saved.id ? saved : d)) : [saved, ...ds]))
        }
        onDelete={(d) => {
          setDealDialog((s) => ({ ...s, open: false }));
          setDeleting({ kind: "deal", item: d });
        }}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.kind ?? "item"}?`}
        description={
          deleting?.kind === "contact" ? (
            <>
              <span className="font-medium text-foreground">
                {fullName(deleting.item.first_name, deleting.item.last_name)}
              </span>{" "}
              will be permanently deleted. Their tasks, deals and history are kept and unlinked.
            </>
          ) : deleting?.kind === "company" ? (
            <>
              <span className="font-medium text-foreground">{deleting.item.name}</span> will be permanently deleted.
              Contacts, deals, projects and tasks linked to it are kept and unlinked.
            </>
          ) : deleting?.kind === "deal" ? (
            <>
              <span className="font-medium text-foreground">{deleting.item.title}</span> will be permanently deleted.
            </>
          ) : null
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result =
            deleting.kind === "contact"
              ? await deleteContact(deleting.item.id)
              : deleting.kind === "company"
                ? await deleteCompany(deleting.item.id)
                : await deleteDeal(deleting.item.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          if (deleting.kind === "deal") setDeals((ds) => ds.filter((d) => d.id !== deleting.item.id));
          toast.success(`${deleting.kind[0]!.toUpperCase()}${deleting.kind.slice(1)} deleted`);
        }}
      />
    </div>
  );
}
