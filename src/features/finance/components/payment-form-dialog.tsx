"use client";

import { format } from "date-fns";
import { useMemo, useState } from "react";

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
import { formatCurrency } from "../../shared/format";
import type { Lookups } from "../../shared/types";
import { savePayment } from "../actions";
import { PAYMENT_METHOD, type PaymentMethod } from "../options";
import { balanceDue } from "../totals";
import type { OpenInvoiceRef, Payment } from "../types";

type FormState = {
  invoice_id: string | null;
  company_id: string | null;
  amount: string;
  received_on: string;
  method: PaymentMethod;
  reference: string;
  notes: string;
};

function toForm(p?: Payment | null, defaults?: Partial<FormState>): FormState {
  return {
    invoice_id: p?.invoice_id ?? null,
    company_id: p?.company_id ?? null,
    amount: p ? String(p.amount) : "",
    received_on: p?.received_on ?? format(new Date(), "yyyy-MM-dd"),
    method: p?.method ?? "bank_transfer",
    reference: p?.reference ?? "",
    notes: p?.notes ?? "",
    ...(p ? {} : defaults),
  };
}

export function PaymentFormDialog({
  open,
  onOpenChange,
  payment,
  invoices,
  lookups,
  defaults,
  lockInvoice = false,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment?: Payment | null;
  /** Invoices that can take a payment. */
  invoices: OpenInvoiceRef[];
  lookups: Pick<Lookups, "companies">;
  defaults?: Partial<FormState>;
  /** Hide the invoice picker (recording from an invoice page). */
  lockInvoice?: boolean;
  onSaved?: (payment: Payment) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(payment, defaults));
  const isEdit = Boolean(payment);
  const save = useAction((input: FormState) => savePayment(payment?.id ?? null, input), {
    success: isEdit ? "Payment updated" : "Payment recorded",
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (payment?.id ?? `new:${defaults?.invoice_id ?? ""}`) : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(payment, defaults));
      setFieldErrors({});
    }
  }

  const companyNames = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c.name])), [lookups.companies]);
  const invoiceOptions = useMemo(() => {
    const list = [...invoices];
    // Keep the linked invoice selectable when editing, even if it is now fully paid.
    if (payment?.invoice_id && !list.some((i) => i.id === payment.invoice_id)) {
      list.unshift({
        id: payment.invoice_id,
        number: "Current invoice",
        company_id: null,
        total: 0,
        amount_paid: 0,
        due_date: null,
      });
    }
    return list;
  }, [invoices, payment]);
  const selected = invoiceOptions.find((i) => i.id === form.invoice_id);
  // When editing, this payment's own amount is part of amount_paid.
  const available = selected
    ? balanceDue(selected) + (payment && payment.invoice_id === selected.id ? payment.amount : 0)
    : null;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;

  function chooseInvoice(id: string | null) {
    const inv = invoiceOptions.find((i) => i.id === id);
    setForm((f) => ({
      ...f,
      invoice_id: id,
      company_id: inv?.company_id ?? f.company_id,
      amount: inv && !f.amount ? String(balanceDue(inv)) : f.amount,
    }));
  }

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
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit payment" : "Record payment"}</DialogTitle>
            <DialogDescription>
              {lockInvoice && selected
                ? `Money received against ${selected.number}. The invoice status updates automatically.`
                : "Money received. Apply it to an invoice to mark the invoice paid."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            {lockInvoice ? null : (
              <Field
                label="Invoice"
                htmlFor="payment-invoice"
                error={errors.invoice_id}
                className="sm:col-span-2"
                hint={invoices.length ? undefined : "No unpaid invoices. You can still record income without one."}
              >
                <OptionSelect
                  id="payment-invoice"
                  nullable
                  noneLabel="Not linked to an invoice"
                  placeholder="Not linked to an invoice"
                  value={form.invoice_id}
                  options={invoiceOptions.map((i) => ({
                    value: i.id,
                    label: `${i.number}${i.company_id ? ` · ${companyNames.get(i.company_id) ?? ""}` : ""}${
                      i.total ? ` · ${formatCurrency(balanceDue(i))} due` : ""
                    }`,
                  }))}
                  onChange={chooseInvoice}
                />
              </Field>
            )}
            <Field
              label="Amount (USD)"
              htmlFor="payment-amount"
              error={errors.amount}
              hint={available !== null ? `${formatCurrency(available)} left to pay` : undefined}
            >
              <Input
                id="payment-amount"
                autoFocus
                inputMode="decimal"
                value={form.amount}
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount) || undefined}
                onChange={(e) => set("amount", e.target.value)}
              />
            </Field>
            <Field label="Date received" htmlFor="payment-date" error={errors.received_on}>
              <Input
                id="payment-date"
                type="date"
                value={form.received_on}
                aria-invalid={Boolean(errors.received_on) || undefined}
                onChange={(e) => set("received_on", e.target.value)}
              />
            </Field>
            <Field label="Method" htmlFor="payment-method">
              <OptionSelect
                id="payment-method"
                value={form.method}
                options={PAYMENT_METHOD.options.map((o) => ({ value: o.value, label: o.label }))}
                onChange={(v) => set("method", (v ?? "bank_transfer") as PaymentMethod)}
              />
            </Field>
            <Field label="Reference" htmlFor="payment-reference" error={errors.reference}>
              <Input
                id="payment-reference"
                value={form.reference}
                maxLength={200}
                placeholder="Transaction or check no."
                onChange={(e) => set("reference", e.target.value)}
              />
            </Field>
            {selected ? null : (
              <Field label="Paid by" htmlFor="payment-company" className="sm:col-span-2">
                <OptionSelect
                  id="payment-company"
                  nullable
                  noneLabel="No company"
                  placeholder="No company"
                  value={form.company_id}
                  options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
                  onChange={(v) => set("company_id", v)}
                />
              </Field>
            )}
            <Field label="Notes" htmlFor="payment-notes" error={errors.notes} className="sm:col-span-2">
              <Textarea
                id="payment-notes"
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
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
