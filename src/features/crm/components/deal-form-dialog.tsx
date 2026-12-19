"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AttachmentsPanel } from "@/features/documents/components/attachments-panel";

import { Field } from "../../shared/components/field";
import { memberName } from "../../shared/components/member-avatar";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { fullName } from "../../shared/format";
import type { Deal, DealStage, Lookups } from "../../shared/types";
import { createDeal, updateDeal } from "../actions";
import type { DealInput } from "../schema";

type FormState = {
  title: string;
  value: string;
  currency: string;
  stage_id: string | null;
  company_id: string | null;
  contact_id: string | null;
  expected_close_date: string;
  notes: string;
  owner_id: string | null;
};

export type DealDefaults = Partial<Pick<FormState, "stage_id" | "company_id" | "contact_id">>;

function toForm(d: Deal | null | undefined, stages: DealStage[], defaults: DealDefaults = {}): FormState {
  return {
    title: d?.title ?? "",
    value: d ? String(d.value) : "",
    currency: d?.currency ?? "USD",
    stage_id: d?.stage_id ?? defaults.stage_id ?? stages[0]?.id ?? null,
    company_id: d ? d.company_id : (defaults.company_id ?? null),
    contact_id: d ? d.contact_id : (defaults.contact_id ?? null),
    expected_close_date: d?.expected_close_date ?? "",
    notes: d?.notes ?? "",
    owner_id: d?.owner_id ?? null,
  };
}

export function DealFormDialog({
  open,
  onOpenChange,
  deal,
  stages,
  lookups,
  defaults,
  onSaved,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  stages: DealStage[];
  lookups: Pick<Lookups, "companies" | "contacts" | "members">;
  defaults?: DealDefaults;
  onSaved?: (deal: Deal) => void;
  /** Shows a Delete button when editing. */
  onDelete?: (deal: Deal) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(deal, stages, defaults));
  const isEdit = Boolean(deal);
  const save = useAction((input: DealInput) => (deal ? updateDeal(deal.id, input) : createDeal(input)), {
    success: isEdit ? "Deal updated" : "Deal created",
  });
  const { setFieldErrors } = save;

  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (deal?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(deal, stages, defaults));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await save.run({ ...form, stage_id: form.stage_id ?? "" });
    if (saved) {
      onSaved?.(saved);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit deal" : "New deal"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update this opportunity." : "Track a sales opportunity through your pipeline."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deal name" htmlFor="deal-title" error={errors.title} className="sm:col-span-2">
              <Input
                id="deal-title"
                autoFocus
                value={form.title}
                maxLength={200}
                placeholder="e.g. Annual support contract"
                aria-invalid={Boolean(errors.title) || undefined}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field label="Value" htmlFor="deal-value" error={errors.value}>
              <Input
                id="deal-value"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="0.00"
                value={form.value}
                aria-invalid={Boolean(errors.value) || undefined}
                onChange={(e) => set("value", e.target.value)}
              />
            </Field>
            <Field label="Currency" htmlFor="deal-currency" error={errors.currency}>
              <Input
                id="deal-currency"
                value={form.currency}
                maxLength={3}
                className="uppercase"
                onChange={(e) => set("currency", e.target.value.toUpperCase())}
              />
            </Field>
            <Field label="Stage" htmlFor="deal-stage" error={errors.stage_id}>
              <OptionSelect
                id="deal-stage"
                value={form.stage_id}
                options={stages.map((s) => ({
                  value: s.id,
                  label: s.name,
                  tone: s.is_won ? "green" : s.is_lost ? "neutral" : "blue",
                }))}
                onChange={(v) => set("stage_id", v)}
              />
            </Field>
            <Field label="Expected close" htmlFor="deal-close" error={errors.expected_close_date}>
              <Input
                id="deal-close"
                type="date"
                value={form.expected_close_date}
                onChange={(e) => set("expected_close_date", e.target.value)}
              />
            </Field>
            <Field label="Company" htmlFor="deal-company">
              <OptionSelect
                id="deal-company"
                nullable
                noneLabel="No company"
                placeholder="No company"
                value={form.company_id}
                options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(v) => set("company_id", v)}
              />
            </Field>
            <Field label="Contact" htmlFor="deal-contact">
              <OptionSelect
                id="deal-contact"
                nullable
                noneLabel="No contact"
                placeholder="No contact"
                value={form.contact_id}
                options={lookups.contacts.map((c) => ({ value: c.id, label: fullName(c.first_name, c.last_name) }))}
                onChange={(v) => {
                  set("contact_id", v);
                  const contact = lookups.contacts.find((c) => c.id === v);
                  if (contact?.company_id && !form.company_id) set("company_id", contact.company_id);
                }}
              />
            </Field>
            <Field label="Owner" htmlFor="deal-owner" className="sm:col-span-2">
              <OptionSelect
                id="deal-owner"
                nullable
                noneLabel={isEdit ? "No owner" : "Me"}
                placeholder={isEdit ? "No owner" : "Me"}
                value={form.owner_id}
                options={lookups.members.map((m) => ({ value: m.user_id, label: memberName(m) }))}
                onChange={(v) => set("owner_id", v)}
              />
            </Field>
            <Field label="Notes" htmlFor="deal-notes" error={errors.notes} className="sm:col-span-2">
              <Textarea id="deal-notes" rows={3} value={form.notes} maxLength={10_000} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>

          <DialogFooter>
            {deal && onDelete ? (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive hover:text-destructive"
                disabled={save.pending}
                onClick={() => onDelete(deal)}
              >
                <Trash2 /> Delete
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending || !stages.length}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create deal"}
            </Button>
          </DialogFooter>
        </form>
        {deal ? <AttachmentsPanel target={{ field: "deal_id", id: deal.id }} canEdit className="border-t pt-4" /> : null}
      </DialogContent>
    </Dialog>
  );
}
