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
import { cn } from "@/lib/utils";

import { Field } from "../../shared/components/field";
import { memberName } from "../../shared/components/member-avatar";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { PRIORITY, PROJECT_COLOR_CLASS, PROJECT_COLORS, PROJECT_STATUS, type ProjectColor } from "../../shared/options";
import type { Lookups, Project } from "../../shared/types";
import { createProject, updateProject } from "../actions";
import type { ProjectInput } from "../schema";

type FormState = {
  name: string;
  description: string;
  status: Project["status"];
  priority: Project["priority"];
  color: ProjectColor;
  start_date: string;
  due_date: string;
  budget: string;
  company_id: string | null;
  owner_id: string | null;
};

function toForm(project?: Project | null, companyId?: string | null): FormState {
  return {
    name: project?.name ?? "",
    description: project?.description ?? "",
    status: project?.status ?? "planning",
    priority: project?.priority ?? "medium",
    color: (PROJECT_COLORS as readonly string[]).includes(project?.color ?? "")
      ? (project!.color as ProjectColor)
      : "indigo",
    start_date: project?.start_date ?? "",
    due_date: project?.due_date ?? "",
    budget: project?.budget != null ? String(project.budget) : "",
    company_id: project ? project.company_id : (companyId ?? null),
    owner_id: project?.owner_id ?? null,
  };
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  lookups,
  defaultCompanyId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
  lookups: Pick<Lookups, "companies" | "members">;
  defaultCompanyId?: string | null;
  onSaved?: (project: Project) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(project, defaultCompanyId));
  const isEdit = Boolean(project);
  const save = useAction((input: ProjectInput) => (project ? updateProject(project.id, input) : createProject(input)), {
    success: isEdit ? "Project updated" : "Project created",
  });
  const { setFieldErrors } = save;

  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (project?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(project, defaultCompanyId));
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
            <DialogTitle>{isEdit ? "Edit project" : "New project"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update the project details." : "Set up a project to group tasks, notes and deadlines."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <Field label="Name" htmlFor="project-name" error={errors.name}>
              <Input
                id="project-name"
                autoFocus
                value={form.name}
                maxLength={200}
                placeholder="e.g. Website redesign"
                aria-invalid={Boolean(errors.name) || undefined}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>

            <Field label="Color">
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Project color">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={form.color === c}
                    aria-label={c}
                    onClick={() => set("color", c)}
                    className={cn(
                      "size-6 rounded-md ring-offset-2 ring-offset-background transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      PROJECT_COLOR_CLASS[c],
                      form.color === c && "ring-2 ring-foreground/70",
                    )}
                  />
                ))}
              </div>
            </Field>

            <Field label="Description" htmlFor="project-description" error={errors.description}>
              <Textarea
                id="project-description"
                rows={3}
                value={form.description}
                maxLength={10_000}
                placeholder="Goals, scope and key deliverables"
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status" htmlFor="project-status">
                <OptionSelect
                  id="project-status"
                  value={form.status}
                  options={PROJECT_STATUS.options}
                  onChange={(v) => v && set("status", v as Project["status"])}
                />
              </Field>
              <Field label="Priority" htmlFor="project-priority">
                <OptionSelect
                  id="project-priority"
                  value={form.priority}
                  options={PRIORITY.options}
                  onChange={(v) => v && set("priority", v as Project["priority"])}
                />
              </Field>
              <Field label="Start date" htmlFor="project-start" error={errors.start_date}>
                <Input
                  id="project-start"
                  type="date"
                  value={form.start_date}
                  onChange={(e) => set("start_date", e.target.value)}
                />
              </Field>
              <Field label="Due date" htmlFor="project-due" error={errors.due_date}>
                <Input
                  id="project-due"
                  type="date"
                  value={form.due_date}
                  min={form.start_date || undefined}
                  aria-invalid={Boolean(errors.due_date) || undefined}
                  onChange={(e) => set("due_date", e.target.value)}
                />
              </Field>
              {lookups.companies.length || form.company_id ? (
                <Field label="Client" htmlFor="project-company">
                  <OptionSelect
                    id="project-company"
                    nullable
                    noneLabel="No client"
                    placeholder="No client"
                    value={form.company_id}
                    options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                    onChange={(v) => set("company_id", v)}
                  />
                </Field>
              ) : null}
              <Field label="Owner" htmlFor="project-owner" hint={isEdit ? undefined : "Defaults to you"}>
                <OptionSelect
                  id="project-owner"
                  nullable
                  noneLabel={isEdit ? "No owner" : "Me"}
                  placeholder={isEdit ? "No owner" : "Me"}
                  value={form.owner_id}
                  options={lookups.members.map((m) => ({ value: m.user_id, label: memberName(m) }))}
                  onChange={(v) => set("owner_id", v)}
                />
              </Field>
              <Field label="Budget (USD)" htmlFor="project-budget" error={errors.budget}>
                <Input
                  id="project-budget"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={form.budget}
                  onChange={(e) => set("budget", e.target.value)}
                />
              </Field>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
