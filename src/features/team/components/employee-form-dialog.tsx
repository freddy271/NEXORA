"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { Field } from "../../shared/components/field";
import { memberName } from "../../shared/components/member-avatar";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { fullName } from "../../shared/format";
import type { Member } from "../../shared/types";
import { createEmployee, updateEmployee } from "../actions";
import { EMPLOYEE_STATUS, EMPLOYMENT_TYPE, type EmployeeStatus, type EmploymentType } from "../options";
import type { EmployeeInput } from "../schema";
import type { Department, Employee } from "../types";

type FormState = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  job_title: string;
  department_id: string | null;
  manager_id: string | null;
  user_id: string | null;
  employment_type: EmploymentType;
  status: EmployeeStatus;
  location: string;
  start_date: string;
  end_date: string;
  time_off_allowance: string;
  notes: string;
};

export type EmployeeDefaults = Partial<Pick<FormState, "first_name" | "last_name" | "user_id" | "department_id">>;

function toForm(e: Employee | null | undefined, defaults: EmployeeDefaults = {}): FormState {
  return {
    first_name: e?.first_name ?? defaults.first_name ?? "",
    last_name: e?.last_name ?? defaults.last_name ?? "",
    email: e?.email ?? "",
    phone: e?.phone ?? "",
    job_title: e?.job_title ?? "",
    department_id: e?.department_id ?? defaults.department_id ?? null,
    manager_id: e?.manager_id ?? null,
    user_id: e?.user_id ?? defaults.user_id ?? null,
    employment_type: e?.employment_type ?? "full_time",
    status: e?.status ?? "active",
    location: e?.location ?? "",
    start_date: e?.start_date ?? "",
    end_date: e?.end_date ?? "",
    time_off_allowance: String(e?.time_off_allowance ?? 25),
    notes: e?.notes ?? "",
  };
}

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
  defaults,
  employees,
  departments,
  members,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  defaults?: EmployeeDefaults;
  employees: Employee[];
  departments: Department[];
  members: Member[];
}) {
  const [form, setForm] = useState<FormState>(() => toForm(employee, defaults));
  const isEdit = Boolean(employee);
  const save = useAction((input: EmployeeInput) => (employee ? updateEmployee(employee.id, input) : createEmployee(input)), {
    success: isEdit ? "Employee updated" : "Employee added",
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (employee?.id ?? `new:${defaults?.user_id ?? ""}`) : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(employee, defaults));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;
  const linkedElsewhere = new Set(employees.filter((e) => e.user_id && e.id !== employee?.id).map((e) => e.user_id!));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run(form)) onOpenChange(false);
  }

  const date = (key: "start_date" | "end_date", label: string) => (
    <Field label={label} htmlFor={`employee-${key}`} error={errors[key]} className="sm:col-span-2">
      <Input
        id={`employee-${key}`}
        type="date"
        value={form[key]}
        aria-invalid={Boolean(errors[key]) || undefined}
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit employee" : "Add employee"}</DialogTitle>
            <DialogDescription>
              People who work for the business. Link someone to their Nexora account to connect their tasks and time off.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-6">
            <Field label="First name" htmlFor="employee-first" error={errors.first_name} className="sm:col-span-3">
              <Input
                id="employee-first"
                autoFocus
                value={form.first_name}
                maxLength={100}
                aria-invalid={Boolean(errors.first_name) || undefined}
                onChange={(e) => set("first_name", e.target.value)}
              />
            </Field>
            <Field label="Last name" htmlFor="employee-last" error={errors.last_name} className="sm:col-span-3">
              <Input id="employee-last" value={form.last_name} maxLength={100} onChange={(e) => set("last_name", e.target.value)} />
            </Field>
            <Field label="Job title" htmlFor="employee-title" error={errors.job_title} className="sm:col-span-3">
              <Input id="employee-title" value={form.job_title} maxLength={120} onChange={(e) => set("job_title", e.target.value)} />
            </Field>
            <Field label="Department" htmlFor="employee-department" className="sm:col-span-3">
              <OptionSelect
                id="employee-department"
                nullable
                noneLabel="No department"
                placeholder="No department"
                value={form.department_id}
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                onChange={(v) => set("department_id", v)}
              />
            </Field>
            <Field label="Email" htmlFor="employee-email" error={errors.email} className="sm:col-span-3">
              <Input
                id="employee-email"
                type="email"
                value={form.email}
                aria-invalid={Boolean(errors.email) || undefined}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field label="Phone" htmlFor="employee-phone" error={errors.phone} className="sm:col-span-3">
              <Input
                id="employee-phone"
                type="tel"
                value={form.phone}
                aria-invalid={Boolean(errors.phone) || undefined}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Reports to" htmlFor="employee-manager" error={errors.manager_id} className="sm:col-span-3">
              <OptionSelect
                id="employee-manager"
                nullable
                noneLabel="No manager"
                placeholder="No manager"
                value={form.manager_id}
                options={employees
                  .filter((e) => e.id !== employee?.id && e.status !== "former")
                  .map((e) => ({ value: e.id, label: fullName(e.first_name, e.last_name) }))}
                onChange={(v) => set("manager_id", v)}
              />
            </Field>
            <Field
              label="Nexora account"
              htmlFor="employee-user"
              error={errors.user_id}
              hint="Links their tasks and lets them request time off"
              className="sm:col-span-3"
            >
              <OptionSelect
                id="employee-user"
                nullable
                noneLabel="Not linked"
                placeholder="Not linked"
                value={form.user_id}
                options={members
                  .filter((m) => !linkedElsewhere.has(m.user_id))
                  .map((m) => ({ value: m.user_id, label: memberName(m) }))}
                onChange={(v) => set("user_id", v)}
              />
            </Field>
            <Field label="Employment" htmlFor="employee-type" className="sm:col-span-2">
              <OptionSelect
                id="employee-type"
                value={form.employment_type}
                options={EMPLOYMENT_TYPE.options}
                onChange={(v) => v && set("employment_type", v as EmploymentType)}
              />
            </Field>
            <Field label="Status" htmlFor="employee-status" className="sm:col-span-2">
              <OptionSelect
                id="employee-status"
                value={form.status}
                options={EMPLOYEE_STATUS.options}
                onChange={(v) => v && set("status", v as EmployeeStatus)}
              />
            </Field>
            <Field label="Work location" htmlFor="employee-location" error={errors.location} className="sm:col-span-2">
              <Input
                id="employee-location"
                value={form.location}
                maxLength={120}
                placeholder="Office, remote…"
                onChange={(e) => set("location", e.target.value)}
              />
            </Field>
            {date("start_date", "Start date")}
            {date("end_date", "End date")}
            <Field
              label="Time off per year"
              htmlFor="employee-allowance"
              error={errors.time_off_allowance}
              hint="Days"
              className="sm:col-span-2"
            >
              <Input
                id="employee-allowance"
                type="number"
                inputMode="decimal"
                min={0}
                max={366}
                step="0.5"
                value={form.time_off_allowance}
                aria-invalid={Boolean(errors.time_off_allowance) || undefined}
                onChange={(e) => set("time_off_allowance", e.target.value)}
              />
            </Field>
            <Field label="Notes" htmlFor="employee-notes" error={errors.notes} className="sm:col-span-6">
              <Textarea id="employee-notes" rows={2} value={form.notes} maxLength={10_000} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Add employee"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
