"use client";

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

import { Field } from "../../shared/components/field";
import { memberName } from "../../shared/components/member-avatar";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { LIFECYCLE_STAGE } from "../../shared/options";
import type { Contact, Lookups } from "../../shared/types";
import { createContact, updateContact } from "../actions";
import type { ContactInput } from "../schema";

type FormState = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  job_title: string;
  company_id: string | null;
  lifecycle_stage: Contact["lifecycle_stage"];
  source: string;
  notes: string;
  owner_id: string | null;
};

function toForm(c?: Contact | null, companyId?: string | null): FormState {
  return {
    first_name: c?.first_name ?? "",
    last_name: c?.last_name ?? "",
    email: c?.email ?? "",
    phone: c?.phone ?? "",
    job_title: c?.job_title ?? "",
    company_id: c ? c.company_id : (companyId ?? null),
    lifecycle_stage: c?.lifecycle_stage ?? "lead",
    source: c?.source ?? "",
    notes: c?.notes ?? "",
    owner_id: c?.owner_id ?? null,
  };
}

export function ContactFormDialog({
  open,
  onOpenChange,
  contact,
  lookups,
  defaultCompanyId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  lookups: Pick<Lookups, "companies" | "members">;
  defaultCompanyId?: string | null;
  onSaved?: (contact: Contact) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(contact, defaultCompanyId));
  const isEdit = Boolean(contact);
  const save = useAction((input: ContactInput) => (contact ? updateContact(contact.id, input) : createContact(input)), {
    success: isEdit ? "Contact updated" : "Contact created",
  });
  const { setFieldErrors } = save;

  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (contact?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(contact, defaultCompanyId));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await save.run(form);
    if (saved) {
      onSaved?.(saved);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit contact" : "New contact"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update this person's details." : "Add a lead, prospect or customer."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="contact-first" error={errors.first_name}>
              <Input
                id="contact-first"
                autoFocus
                value={form.first_name}
                maxLength={100}
                aria-invalid={Boolean(errors.first_name) || undefined}
                onChange={(e) => set("first_name", e.target.value)}
              />
            </Field>
            <Field label="Last name" htmlFor="contact-last" error={errors.last_name}>
              <Input id="contact-last" value={form.last_name} maxLength={100} onChange={(e) => set("last_name", e.target.value)} />
            </Field>
            <Field label="Email" htmlFor="contact-email" error={errors.email}>
              <Input
                id="contact-email"
                type="email"
                autoComplete="off"
                value={form.email}
                aria-invalid={Boolean(errors.email) || undefined}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field label="Phone" htmlFor="contact-phone" error={errors.phone}>
              <Input
                id="contact-phone"
                type="tel"
                value={form.phone}
                aria-invalid={Boolean(errors.phone) || undefined}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Company" htmlFor="contact-company">
              <OptionSelect
                id="contact-company"
                nullable
                noneLabel="No company"
                placeholder="No company"
                value={form.company_id}
                options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(v) => set("company_id", v)}
              />
            </Field>
            <Field label="Job title" htmlFor="contact-title" error={errors.job_title}>
              <Input id="contact-title" value={form.job_title} maxLength={120} onChange={(e) => set("job_title", e.target.value)} />
            </Field>
            <Field label="Stage" htmlFor="contact-stage">
              <OptionSelect
                id="contact-stage"
                value={form.lifecycle_stage}
                options={LIFECYCLE_STAGE.options}
                onChange={(v) => v && set("lifecycle_stage", v as Contact["lifecycle_stage"])}
              />
            </Field>
            <Field label="Source" htmlFor="contact-source" error={errors.source}>
              <Input
                id="contact-source"
                value={form.source}
                maxLength={120}
                placeholder="e.g. Referral, Website"
                onChange={(e) => set("source", e.target.value)}
              />
            </Field>
            <Field label="Owner" htmlFor="contact-owner" className="sm:col-span-2">
              <OptionSelect
                id="contact-owner"
                nullable
                noneLabel={isEdit ? "No owner" : "Me"}
                placeholder={isEdit ? "No owner" : "Me"}
                value={form.owner_id}
                options={lookups.members.map((m) => ({ value: m.user_id, label: memberName(m) }))}
                onChange={(v) => set("owner_id", v)}
              />
            </Field>
            <Field label="Notes" htmlFor="contact-notes" error={errors.notes} className="sm:col-span-2">
              <Textarea id="contact-notes" rows={3} value={form.notes} maxLength={10_000} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create contact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
