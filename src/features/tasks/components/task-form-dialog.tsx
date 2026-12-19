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
import { AttachmentsPanel } from "@/features/documents/components/attachments-panel";

import { Field } from "../../shared/components/field";
import { memberName } from "../../shared/components/member-avatar";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { fullName } from "../../shared/format";
import { PRIORITY, projectColorClass, TASK_STATUS } from "../../shared/options";
import type { Lookups, Task } from "../../shared/types";
import { createTask, updateTask } from "../actions";
import type { TaskInput } from "../schema";

type FormState = {
  title: string;
  description: string;
  status: Task["status"];
  priority: Task["priority"];
  due_date: string;
  project_id: string | null;
  contact_id: string | null;
  company_id: string | null;
  deal_id: string | null;
  assignee_id: string | null;
};

export type TaskDefaults = Partial<Pick<FormState, "project_id" | "contact_id" | "company_id" | "deal_id" | "status" | "assignee_id">>;

function toForm(task: Task | null | undefined, defaults: TaskDefaults = {}): FormState {
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    status: task?.status ?? defaults.status ?? "todo",
    priority: task?.priority ?? "medium",
    due_date: task?.due_date ?? "",
    project_id: task ? task.project_id : (defaults.project_id ?? null),
    contact_id: task ? task.contact_id : (defaults.contact_id ?? null),
    company_id: task ? task.company_id : (defaults.company_id ?? null),
    deal_id: task ? task.deal_id : (defaults.deal_id ?? null),
    assignee_id: task ? task.assignee_id : (defaults.assignee_id ?? null),
  };
}

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  defaults,
  lookups,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  defaults?: TaskDefaults;
  lookups: Lookups;
  onSaved?: (task: Task) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(task, defaults));
  const isEdit = Boolean(task);
  const save = useAction((input: TaskInput) => (task ? updateTask(task.id, input) : createTask(input)), {
    success: isEdit ? "Task updated" : "Task created",
  });
  const { setFieldErrors } = save;

  // Reset the form each time the dialog opens (state adjusted during render, not in an effect).
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (task?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(task, defaults));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await save.run({
      ...form,
      reminder_at: task?.reminder_at ?? null,
    });
    if (saved) {
      onSaved?.(saved);
      onOpenChange(false);
    }
  }

  const errors = save.fieldErrors;

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit task" : "New task"}</DialogTitle>
            <DialogDescription>
              {isEdit ? "Update the details of this task." : "Add a task and link it to a project or customer."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <Field label="Title" htmlFor="task-title" error={errors.title}>
              <Input
                id="task-title"
                autoFocus
                value={form.title}
                maxLength={300}
                placeholder="e.g. Send the revised proposal"
                aria-invalid={Boolean(errors.title) || undefined}
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>

            <Field label="Description" htmlFor="task-description" error={errors.description}>
              <Textarea
                id="task-description"
                rows={3}
                value={form.description}
                maxLength={10_000}
                placeholder="Add details, links or acceptance criteria"
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Status" htmlFor="task-status">
                <OptionSelect
                  id="task-status"
                  value={form.status}
                  options={TASK_STATUS.options}
                  onChange={(v) => v && set("status", v as Task["status"])}
                />
              </Field>
              <Field label="Priority" htmlFor="task-priority">
                <OptionSelect
                  id="task-priority"
                  value={form.priority}
                  options={PRIORITY.options}
                  onChange={(v) => v && set("priority", v as Task["priority"])}
                />
              </Field>
              <Field label="Due date" htmlFor="task-due" error={errors.due_date}>
                <Input
                  id="task-due"
                  type="date"
                  value={form.due_date}
                  onChange={(e) => set("due_date", e.target.value)}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Assignee" htmlFor="task-assignee">
                <OptionSelect
                  id="task-assignee"
                  nullable
                  noneLabel="Unassigned"
                  placeholder="Unassigned"
                  value={form.assignee_id}
                  options={lookups.members.map((m) => ({ value: m.user_id, label: memberName(m) }))}
                  onChange={(v) => set("assignee_id", v)}
                />
              </Field>
              <Field label="Project" htmlFor="task-project">
                <OptionSelect
                  id="task-project"
                  nullable
                  noneLabel="No project"
                  placeholder="No project"
                  value={form.project_id}
                  options={lookups.projects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    swatchClass: projectColorClass(p.color),
                  }))}
                  onChange={(v) => set("project_id", v)}
                />
              </Field>
              {lookups.contacts.length || form.contact_id ? (
                <Field label="Contact" htmlFor="task-contact">
                  <OptionSelect
                    id="task-contact"
                    nullable
                    noneLabel="No contact"
                    placeholder="No contact"
                    value={form.contact_id}
                    options={lookups.contacts.map((c) => ({ value: c.id, label: fullName(c.first_name, c.last_name) }))}
                    onChange={(v) => {
                      set("contact_id", v);
                      // Fill the company from the contact when none is chosen yet.
                      const contact = lookups.contacts.find((c) => c.id === v);
                      if (contact?.company_id && !form.company_id) set("company_id", contact.company_id);
                    }}
                  />
                </Field>
              ) : null}
              {lookups.companies.length || form.company_id ? (
                <Field label="Company" htmlFor="task-company">
                  <OptionSelect
                    id="task-company"
                    nullable
                    noneLabel="No company"
                    placeholder="No company"
                    value={form.company_id}
                    options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                    onChange={(v) => set("company_id", v)}
                  />
                </Field>
              ) : null}
              {lookups.deals.length || form.deal_id ? (
                <Field label="Deal" htmlFor="task-deal" className="sm:col-span-2">
                  <OptionSelect
                    id="task-deal"
                    nullable
                    noneLabel="No deal"
                    placeholder="No deal"
                    value={form.deal_id}
                    options={lookups.deals.map((d) => ({ value: d.id, label: d.title }))}
                    onChange={(v) => set("deal_id", v)}
                  />
                </Field>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create task"}
            </Button>
          </DialogFooter>
        </form>
        {task ? <AttachmentsPanel target={{ field: "task_id", id: task.id }} canEdit className="border-t pt-4" /> : null}
      </DialogContent>
    </Dialog>
  );
}
