"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { Field } from "../../shared/components/field";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { fullName } from "../../shared/format";
import { createDepartment, updateDepartment } from "../actions";
import type { DepartmentInput } from "../schema";
import type { Department, Employee } from "../types";

export function DepartmentDialog({
  open,
  onOpenChange,
  department,
  employees,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  department: Department | null;
  employees: Employee[];
}) {
  const toForm = (d: Department | null) => ({ name: d?.name ?? "", description: d?.description ?? "", manager_id: d?.manager_id ?? null });
  const [form, setForm] = useState(() => toForm(department));
  const save = useAction(
    (input: DepartmentInput) => (department ? updateDepartment(department.id, input) : createDepartment(input)),
    { success: department ? "Department updated" : "Department created" },
  );
  const { setFieldErrors } = save;
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (department?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(department));
      setFieldErrors({});
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run(form)) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{department ? "Edit department" : "New department"}</DialogTitle>
            <DialogDescription>Group people by team, function or site.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="Name" htmlFor="department-name" error={save.fieldErrors.name}>
              <Input
                id="department-name"
                autoFocus
                value={form.name}
                maxLength={100}
                aria-invalid={Boolean(save.fieldErrors.name) || undefined}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="Head of department" htmlFor="department-manager">
              <OptionSelect
                id="department-manager"
                nullable
                noneLabel="Nobody"
                placeholder="Nobody"
                value={form.manager_id}
                options={employees
                  .filter((e) => e.status !== "former")
                  .map((e) => ({ value: e.id, label: fullName(e.first_name, e.last_name) }))}
                onChange={(v) => setForm((f) => ({ ...f, manager_id: v }))}
              />
            </Field>
            <Field label="Description" htmlFor="department-description" error={save.fieldErrors.description}>
              <Textarea
                id="department-description"
                rows={3}
                value={form.description}
                maxLength={2000}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : department ? "Save changes" : "Create department"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
