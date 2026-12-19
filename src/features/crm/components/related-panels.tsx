"use client";

import { Handshake, Plus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { Section } from "../../shared/components/detail";
import { EmptyState } from "../../shared/components/empty-state";
import { formatCurrency, formatDate } from "../../shared/format";
import { cn } from "@/lib/utils";
import type { Contact, Deal, DealStage, Lookups } from "../../shared/types";
import { deleteContact, deleteDeal } from "../actions";
import { ContactFormDialog } from "./contact-form-dialog";
import { ContactsTable } from "./contacts-table";
import { DealFormDialog, type DealDefaults } from "./deal-form-dialog";

export function RelatedDeals({
  deals,
  stages,
  lookups,
  defaults,
  canEdit,
}: {
  deals: Deal[];
  stages: DealStage[];
  lookups: Lookups;
  defaults: DealDefaults;
  canEdit: boolean;
}) {
  const [dialog, setDialog] = useState<{ open: boolean; item: Deal | null }>({ open: false, item: null });
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const stageMap = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  return (
    <Section
      title="Deals"
      count={deals.length}
      actions={
        canEdit && stages.length ? (
          <Button size="sm" variant="outline" onClick={() => setDialog({ open: true, item: null })}>
            <Plus /> Add deal
          </Button>
        ) : null
      }
    >
      {deals.length === 0 ? (
        <EmptyState compact icon={Handshake} title="No deals" description="Track opportunities with this customer." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {deals.map((d) => {
            const stage = stageMap.get(d.stage_id);
            return (
              <li key={d.id}>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDialog({ open: true, item: d })}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl enabled:hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {d.expected_close_date ? `Expected ${formatDate(d.expected_close_date)}` : "No close date"}
                    </p>
                  </div>
                  {stage ? (
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.5 text-xs",
                        stage.is_won
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : stage.is_lost
                            ? "bg-muted text-muted-foreground"
                            : "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300",
                      )}
                    >
                      {stage.name}
                    </span>
                  ) : null}
                  <span className="w-24 text-right text-sm font-medium tabular-nums">
                    {formatCurrency(d.value, d.currency)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <DealFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((s) => ({ ...s, open }))}
        deal={dialog.item}
        stages={stages}
        lookups={lookups}
        defaults={defaults}
        onDelete={(d) => {
          setDialog((s) => ({ ...s, open: false }));
          setDeleting(d);
        }}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete deal?"
        description={
          <>
            <span className="font-medium text-foreground">{deleting?.title}</span> will be permanently deleted.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteDeal(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Deal deleted");
        }}
      />
    </Section>
  );
}

export function RelatedContacts({
  contacts,
  companyId,
  lookups,
  canEdit,
}: {
  contacts: Contact[];
  companyId: string;
  lookups: Lookups;
  canEdit: boolean;
}) {
  const [dialog, setDialog] = useState<{ open: boolean; item: Contact | null }>({ open: false, item: null });
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const companies = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c])), [lookups.companies]);
  const members = useMemo(() => new Map(lookups.members.map((m) => [m.user_id, m])), [lookups.members]);

  return (
    <Section
      title="People"
      count={contacts.length}
      actions={
        canEdit ? (
          <Button size="sm" variant="outline" onClick={() => setDialog({ open: true, item: null })}>
            <Plus /> Add contact
          </Button>
        ) : null
      }
    >
      {contacts.length === 0 ? (
        <EmptyState compact icon={Users} title="No contacts" description="Add the people you work with at this company." />
      ) : (
        <ContactsTable
          contacts={contacts}
          companies={companies}
          members={members}
          canEdit={canEdit}
          hideCompany
          onEdit={(c) => setDialog({ open: true, item: c })}
          onDelete={setDeleting}
        />
      )}
      <ContactFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((s) => ({ ...s, open }))}
        contact={dialog.item}
        lookups={lookups}
        defaultCompanyId={companyId}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete contact?"
        description="This contact will be permanently deleted. Their tasks, deals and history are kept and unlinked."
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteContact(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Contact deleted");
        }}
      />
    </Section>
  );
}
