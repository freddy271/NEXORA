"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { Field } from "../../shared/components/field";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import type { Lookups } from "../../shared/types";
import { updateDocument } from "../actions";
import { folderOptions } from "../folders";
import type { DocumentFile, DocumentFolder } from "../types";

type FormState = {
  name: string;
  folder_id: string | null;
  project_id: string | null;
  company_id: string | null;
  deal_id: string | null;
};

function toForm(doc: DocumentFile | null): FormState {
  return {
    name: doc?.name ?? "",
    folder_id: doc?.folder_id ?? null,
    project_id: doc?.project_id ?? null,
    company_id: doc?.company_id ?? null,
    deal_id: doc?.deal_id ?? null,
  };
}

export function DocumentEditDialog({
  doc,
  onOpenChange,
  folders,
  lookups,
  hasCrm,
}: {
  doc: DocumentFile | null;
  onOpenChange: (open: boolean) => void;
  folders: DocumentFolder[];
  lookups: Pick<Lookups, "projects" | "companies" | "deals">;
  hasCrm: boolean;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(doc));
  const save = useAction((input: FormState) => updateDocument(doc!.id, { ...input, task_id: doc!.task_id }), {
    success: "File updated",
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if ((doc?.id ?? null) !== openedFor) {
    setOpenedFor(doc?.id ?? null);
    if (doc) {
      setForm(toForm(doc));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run(form)) onOpenChange(false);
  }

  return (
    <Dialog open={Boolean(doc)} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>File details</DialogTitle>
            <DialogDescription>Rename the file, move it to a folder or link it to your work.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="Name" htmlFor="doc-name" error={errors.name}>
              <Input
                id="doc-name"
                autoFocus
                value={form.name}
                maxLength={255}
                aria-invalid={Boolean(errors.name) || undefined}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label="Folder" htmlFor="doc-folder">
              <OptionSelect
                id="doc-folder"
                nullable
                noneLabel="All files (top level)"
                placeholder="All files (top level)"
                value={form.folder_id}
                options={folderOptions(folders)}
                onChange={(v) => set("folder_id", v)}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Project" htmlFor="doc-project">
                <OptionSelect
                  id="doc-project"
                  nullable
                  noneLabel="No project"
                  placeholder="No project"
                  value={form.project_id}
                  options={lookups.projects.map((p) => ({ value: p.id, label: p.name }))}
                  onChange={(v) => set("project_id", v)}
                />
              </Field>
              <Field label="Company" htmlFor="doc-company" hint={hasCrm ? undefined : "CRM is on Pro and above"}>
                <OptionSelect
                  id="doc-company"
                  nullable
                  noneLabel="No company"
                  placeholder="No company"
                  disabled={!hasCrm && !form.company_id}
                  value={form.company_id}
                  options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                  onChange={(v) => set("company_id", v)}
                />
              </Field>
              <Field label="Deal" htmlFor="doc-deal">
                <OptionSelect
                  id="doc-deal"
                  nullable
                  noneLabel="No deal"
                  placeholder="No deal"
                  disabled={!hasCrm && !form.deal_id}
                  value={form.deal_id}
                  options={lookups.deals.map((d) => ({ value: d.id, label: d.title }))}
                  onChange={(v) => set("deal_id", v)}
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
