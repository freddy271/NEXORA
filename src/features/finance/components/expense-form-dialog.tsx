"use client";

import { format } from "date-fns";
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
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { projectColorClass } from "../../shared/options";
import type { Lookups } from "../../shared/types";
import { saveExpense } from "../actions";
import { EXPENSE_CATEGORY, PAYMENT_METHOD, type ExpenseCategory, type PaymentMethod } from "../options";
import type { Expense } from "../types";

type FormState = {
  spent_on: string;
  amount: string;
  category: ExpenseCategory;
  description: string;
  vendor: string;
  payment_method: PaymentMethod | null;
  project_id: string | null;
  notes: string;
};

function toForm(e?: Expense | null, defaults?: Partial<FormState>): FormState {
  return {
    spent_on: e?.spent_on ?? format(new Date(), "yyyy-MM-dd"),
    amount: e ? String(e.amount) : "",
    category: e?.category ?? "other",
    description: e?.description ?? "",
    vendor: e?.vendor ?? "",
    payment_method: e?.payment_method ?? null,
    project_id: e?.project_id ?? null,
    notes: e?.notes ?? "",
    ...(e ? {} : defaults),
  };
}

export function ExpenseFormDialog({
  open,
  onOpenChange,
  expense,
  lookups,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense?: Expense | null;
  lookups: Pick<Lookups, "projects">;
  defaults?: Partial<FormState>;
  onSaved?: (expense: Expense) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(expense, defaults));
  const isEdit = Boolean(expense);
  const save = useAction((input: FormState) => saveExpense(expense?.id ?? null, input), {
    success: isEdit ? "Expense updated" : "Expense recorded",
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (expense?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(expense, defaults));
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
            <DialogTitle>{isEdit ? "Edit expense" : "Record expense"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Update this expense."
                : "Track money going out. Link it to a project to see what the work costs."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Description"
              htmlFor="expense-description"
              error={errors.description}
              className="sm:col-span-2"
            >
              <Input
                id="expense-description"
                autoFocus
                value={form.description}
                maxLength={300}
                placeholder="e.g. Figma annual plan"
                aria-invalid={Boolean(errors.description) || undefined}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
            <Field label="Amount (USD)" htmlFor="expense-amount" error={errors.amount}>
              <Input
                id="expense-amount"
                inputMode="decimal"
                value={form.amount}
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount) || undefined}
                onChange={(e) => set("amount", e.target.value)}
              />
            </Field>
            <Field label="Date" htmlFor="expense-date" error={errors.spent_on}>
              <Input
                id="expense-date"
                type="date"
                value={form.spent_on}
                aria-invalid={Boolean(errors.spent_on) || undefined}
                onChange={(e) => set("spent_on", e.target.value)}
              />
            </Field>
            <Field label="Category" htmlFor="expense-category" error={errors.category}>
              <OptionSelect
                id="expense-category"
                value={form.category}
                options={EXPENSE_CATEGORY.options}
                onChange={(v) => set("category", (v ?? "other") as ExpenseCategory)}
              />
            </Field>
            <Field label="Vendor" htmlFor="expense-vendor" error={errors.vendor}>
              <Input
                id="expense-vendor"
                value={form.vendor}
                maxLength={200}
                placeholder="Who you paid"
                onChange={(e) => set("vendor", e.target.value)}
              />
            </Field>
            <Field label="Paid with" htmlFor="expense-method">
              <OptionSelect
                id="expense-method"
                nullable
                noneLabel="Not specified"
                placeholder="Not specified"
                value={form.payment_method}
                options={PAYMENT_METHOD.options.map((o) => ({ value: o.value, label: o.label }))}
                onChange={(v) => set("payment_method", v as PaymentMethod | null)}
              />
            </Field>
            <Field label="Project" htmlFor="expense-project">
              <OptionSelect
                id="expense-project"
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
            <Field label="Notes" htmlFor="expense-notes" error={errors.notes} className="sm:col-span-2">
              <Textarea
                id="expense-notes"
                rows={2}
                value={form.notes}
                maxLength={2000}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Record expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
