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
import type { Company, Lookups } from "../../shared/types";
import { createCompany, updateCompany } from "../actions";
import type { CompanyInput } from "../schema";

type FormState = {
  name: string;
  domain: string;
  industry: string;
  phone: string;
  website: string;
  address: string;
  notes: string;
  owner_id: string | null;
};

function toForm(c?: Company | null): FormState {
  return {
    name: c?.name ?? "",
    domain: c?.domain ?? "",
    industry: c?.industry ?? "",
    phone: c?.phone ?? "",
    website: c?.website ?? "",
    address: c?.address ?? "",
    notes: c?.notes ?? "",
    owner_id: c?.owner_id ?? null,
  };
}

export function CompanyFormDialog({
  open,
  onOpenChange,
  company,
  lookups,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  company?: Company | null;
  lookups: Pick<Lookups, "members">;
  onSaved?: (company: Company) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(company));
  const isEdit = Boolean(company);
  const save = useAction((input: CompanyInput) => (company ? updateCompany(company.id, input) : createCompany(input)), {
    success: isEdit ? "Company updated" : "Company created",
  });
  const { setFieldErrors } = save;

  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (company?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(company));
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
            <DialogTitle>{isEdit ? "Edit company" : "New company"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update the company details." : "Companies are your clients and accounts. Link contacts, deals and projects to them."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" htmlFor="company-name" error={errors.name} className="sm:col-span-2">
              <Input
                id="company-name"
                autoFocus
                value={form.name}
                maxLength={200}
                aria-invalid={Boolean(errors.name) || undefined}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label="Industry" htmlFor="company-industry" error={errors.industry}>
              <Input id="company-industry" value={form.industry} maxLength={120} onChange={(e) => set("industry", e.target.value)} />
            </Field>
            <Field label="Phone" htmlFor="company-phone" error={errors.phone}>
              <Input
                id="company-phone"
                type="tel"
                value={form.phone}
                aria-invalid={Boolean(errors.phone) || undefined}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Website" htmlFor="company-website" error={errors.website}>
              <Input
                id="company-website"
                value={form.website}
                placeholder="example.com"
                aria-invalid={Boolean(errors.website) || undefined}
                onChange={(e) => set("website", e.target.value)}
              />
            </Field>
            <Field label="Email domain" htmlFor="company-domain" error={errors.domain}>
              <Input
                id="company-domain"
                value={form.domain}
                maxLength={255}
                placeholder="example.com"
                onChange={(e) => set("domain", e.target.value)}
              />
            </Field>
            <Field label="Address" htmlFor="company-address" error={errors.address} className="sm:col-span-2">
              <Input id="company-address" value={form.address} maxLength={1000} onChange={(e) => set("address", e.target.value)} />
            </Field>
            <Field label="Owner" htmlFor="company-owner" className="sm:col-span-2">
              <OptionSelect
                id="company-owner"
                nullable
                noneLabel={isEdit ? "No owner" : "Me"}
                placeholder={isEdit ? "No owner" : "Me"}
                value={form.owner_id}
                options={lookups.members.map((m) => ({ value: m.user_id, label: memberName(m) }))}
                onChange={(v) => set("owner_id", v)}
              />
            </Field>
            <Field label="Notes" htmlFor="company-notes" error={errors.notes} className="sm:col-span-2">
              <Textarea id="company-notes" rows={3} value={form.notes} maxLength={10_000} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create company"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
