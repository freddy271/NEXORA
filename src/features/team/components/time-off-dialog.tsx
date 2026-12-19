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
import { createTimeOff } from "../actions";
import { countWorkdays } from "../days";
import { TIME_OFF_TYPE, type TimeOffType } from "../options";
import type { Employee } from "../types";

type FormState = {
  employee_id: string | null;
  type: TimeOffType;
  start_date: string;
  end_date: string;
  days: string;
  note: string;
  status: "pending" | "approved";
};

export function TimeOffDialog({
  open,
  onOpenChange,
  employees,
  defaultEmployeeId,
  isAdmin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  defaultEmployeeId: string | null;
  isAdmin: boolean;
}) {
  const init = (): FormState => ({
    employee_id: defaultEmployeeId,
    type: "vacation",
    start_date: "",
    end_date: "",
    days: "",
    note: "",
    status: "pending",
  });
  const [form, setForm] = useState<FormState>(init);
  // Days follow the dates until the person edits them (half days, holidays).
  const [daysEdited, setDaysEdited] = useState(false);
  const save = useAction(createTimeOff, {
    success: (r) => (r.status === "approved" ? "Time off recorded" : "Time off requested"),
  });
  const { setFieldErrors } = save;
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(init());
      setDaysEdited(false);
      setFieldErrors({});
    }
  }

  function setDates(patch: Partial<Pick<FormState, "start_date" | "end_date">>) {
    setForm((f) => {
      const next = { ...f, ...patch };
      if (patch.start_date && (!next.end_date || next.end_date < patch.start_date)) next.end_date = patch.start_date;
      if (!daysEdited && next.start_date && next.end_date) {
        const n = countWorkdays(next.start_date, next.end_date);
        next.days = n ? String(n) : "";
      }
      return next;
    });
  }

  const errors = save.fieldErrors;
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run({ ...form, employee_id: form.employee_id ?? "" })) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isAdmin ? "Add time off" : "Request time off"}</DialogTitle>
            <DialogDescription>
              {isAdmin ? "Request time off, or record leave that's already agreed." : "An owner or admin reviews your request."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Person" htmlFor="pto-employee" error={errors.employee_id} className="sm:col-span-2">
              <OptionSelect
                id="pto-employee"
                value={form.employee_id}
                placeholder="Choose a person"
                invalid={Boolean(errors.employee_id)}
                options={employees
                  .filter((e) => e.status !== "former")
                  .map((e) => ({ value: e.id, label: fullName(e.first_name, e.last_name) }))}
                onChange={(v) => setForm((f) => ({ ...f, employee_id: v }))}
              />
            </Field>
            <Field label="Type" htmlFor="pto-type">
              <OptionSelect
                id="pto-type"
                value={form.type}
                options={TIME_OFF_TYPE.options}
                onChange={(v) => v && setForm((f) => ({ ...f, type: v as TimeOffType }))}
              />
            </Field>
            {isAdmin ? (
              <Field label="Status" htmlFor="pto-status">
                <OptionSelect
                  id="pto-status"
                  value={form.status}
                  options={[
                    { value: "pending", label: "Needs approval", tone: "amber" },
                    { value: "approved", label: "Approved", tone: "green" },
                  ]}
                  onChange={(v) => v && setForm((f) => ({ ...f, status: v as FormState["status"] }))}
                />
              </Field>
            ) : (
              <div />
            )}
            <Field label="First day" htmlFor="pto-start" error={errors.start_date}>
              <Input
                id="pto-start"
                type="date"
                value={form.start_date}
                aria-invalid={Boolean(errors.start_date) || undefined}
                onChange={(e) => setDates({ start_date: e.target.value })}
              />
            </Field>
            <Field label="Last day" htmlFor="pto-end" error={errors.end_date}>
              <Input
                id="pto-end"
                type="date"
                value={form.end_date}
                min={form.start_date || undefined}
                aria-invalid={Boolean(errors.end_date) || undefined}
                onChange={(e) => setDates({ end_date: e.target.value })}
              />
            </Field>
            <Field
              label="Working days"
              htmlFor="pto-days"
              error={errors.days}
              hint="Weekdays are counted for you. Adjust for half days or holidays."
              className="sm:col-span-2"
            >
              <Input
                id="pto-days"
                type="number"
                inputMode="decimal"
                min={0.5}
                step="0.5"
                value={form.days}
                aria-invalid={Boolean(errors.days) || undefined}
                onChange={(e) => {
                  setDaysEdited(true);
                  setForm((f) => ({ ...f, days: e.target.value }));
                }}
              />
            </Field>
            <Field label="Note" htmlFor="pto-note" error={errors.note} className="sm:col-span-2">
              <Textarea
                id="pto-note"
                rows={2}
                value={form.note}
                maxLength={2000}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : form.status === "approved" ? "Record time off" : "Submit request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
