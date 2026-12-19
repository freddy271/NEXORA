"use client";

import { addDays, format, parseISO } from "date-fns";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Field } from "../../shared/components/field";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { formatCurrency, fullName } from "../../shared/format";
import { projectColorClass } from "../../shared/options";
import type { Lookups } from "../../shared/types";
import { saveDocument } from "../actions";
import { KIND_LABEL, type DocumentKind } from "../options";
import type { DocumentInput } from "../schema";
import { computeTotals } from "../totals";
import type { FinanceDocument, LineItem } from "../types";

type LineState = { key: string; description: string; quantity: string; unit_price: string; tax_rate: string };

type FormState = {
  number: string;
  company_id: string | null;
  contact_id: string | null;
  project_id: string | null;
  issue_date: string;
  due_date: string;
  discount: string;
  notes: string;
  terms: string;
  lines: LineState[];
};

let lineSeq = 0;
const newLine = (partial: Partial<LineState> = {}): LineState => ({
  key: `l${++lineSeq}`,
  description: "",
  quantity: "1",
  unit_price: "",
  tax_rate: "0",
  ...partial,
});

const toNumber = (v: string) => {
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

const TERMS = [
  { label: "Due on receipt", days: 0 },
  { label: "Net 15", days: 15 },
  { label: "Net 30", days: 30 },
  { label: "Net 60", days: 60 },
];

export function DocumentEditor({
  kind,
  document,
  items,
  lookups,
  defaults,
}: {
  kind: DocumentKind;
  document?: FinanceDocument | null;
  items?: LineItem[];
  lookups: Lookups;
  defaults?: { company_id?: string | null; project_id?: string | null };
}) {
  const router = useRouter();
  const labels = KIND_LABEL[kind];
  const isEdit = Boolean(document);
  const today = format(new Date(), "yyyy-MM-dd");

  const [form, setForm] = useState<FormState>(() => ({
    number: document?.number ?? "",
    company_id: document?.company_id ?? defaults?.company_id ?? null,
    contact_id: document?.contact_id ?? null,
    project_id: document?.project_id ?? defaults?.project_id ?? null,
    issue_date: document?.issue_date ?? today,
    due_date: document ? (document.due_date ?? "") : format(addDays(new Date(), 30), "yyyy-MM-dd"),
    discount: document?.discount ? String(document.discount) : "",
    notes: document?.notes ?? "",
    terms: document?.terms ?? "",
    lines: items?.length
      ? items.map((i) =>
          newLine({
            description: i.description,
            quantity: String(i.quantity),
            unit_price: String(i.unit_price),
            tax_rate: String(i.tax_rate),
          }),
        )
      : [newLine()],
  }));

  const save = useAction((input: DocumentInput) => saveDocument(kind, document?.id ?? null, input), {
    success: isEdit ? `${labels.one} saved` : `${labels.one} created`,
  });
  const errors = save.fieldErrors;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setLine = (key: string, patch: Partial<LineState>) =>
    setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const totals = useMemo(
    () =>
      computeTotals(
        form.lines.map((l) => ({
          quantity: toNumber(l.quantity),
          unit_price: toNumber(l.unit_price),
          tax_rate: toNumber(l.tax_rate),
        })),
        toNumber(form.discount),
      ),
    [form.lines, form.discount],
  );

  const contacts = useMemo(
    () => lookups.contacts.filter((c) => !form.company_id || c.company_id === form.company_id),
    [lookups.contacts, form.company_id],
  );
  const projects = useMemo(
    () => lookups.projects.filter((p) => p.status !== "cancelled" || p.id === form.project_id),
    [lookups.projects, form.project_id],
  );

  // Line errors come back as items.<index>.<field>.
  const lineError = (index: number, field: string) => errors[`items.${index}.${field}`]?.[0];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Drop untouched blank lines so validation messages line up with what is shown.
    const lines = form.lines.filter((l, i) => i === 0 || l.description.trim() || l.unit_price.trim());
    if (lines.length !== form.lines.length) set("lines", lines);
    const result = await save.run({
      number: form.number,
      company_id: form.company_id,
      contact_id: form.contact_id,
      project_id: form.project_id,
      issue_date: form.issue_date,
      due_date: form.due_date,
      discount: form.discount === "" ? 0 : form.discount,
      notes: form.notes,
      terms: form.terms,
      items: lines.map((l) => ({
        description: l.description,
        quantity: l.quantity,
        unit_price: l.unit_price === "" ? 0 : l.unit_price,
        tax_rate: l.tax_rate === "" ? 0 : l.tax_rate,
      })),
    });
    if (result) {
      router.push(`${labels.path}/${result.id}`);
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href={document ? `${labels.path}/${document.id}` : labels.path}>
            <ArrowLeft /> {document ? document.number : labels.many}
          </Link>
        </Button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">
              {isEdit ? `Edit ${document!.number}` : `New ${labels.one.toLowerCase()}`}
            </h2>
            <p className="text-sm text-muted-foreground">
              {kind === "invoice"
                ? "Totals are calculated as you type. Saving keeps it as a draft until you mark it sent."
                : "Quote the work. Once the client accepts, convert it to an invoice in one click."}
            </p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => router.back()} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : `Create ${labels.one.toLowerCase()}`}
            </Button>
          </div>
        </div>
      </div>

      <section className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
        <Field label="Client" htmlFor="doc-company" className="lg:col-span-2">
          <OptionSelect
            id="doc-company"
            nullable
            noneLabel="No client"
            placeholder={lookups.companies.length ? "Choose a company" : "No companies in the CRM yet"}
            value={form.company_id}
            options={lookups.companies.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(v) =>
              setForm((f) => ({
                ...f,
                company_id: v,
                contact_id:
                  f.contact_id && lookups.contacts.find((c) => c.id === f.contact_id)?.company_id === v
                    ? f.contact_id
                    : null,
              }))
            }
          />
        </Field>
        <Field label="Contact" htmlFor="doc-contact" className="lg:col-span-2">
          <OptionSelect
            id="doc-contact"
            nullable
            noneLabel="No contact"
            placeholder="No contact"
            value={form.contact_id}
            options={contacts.map((c) => ({ value: c.id, label: fullName(c.first_name, c.last_name) }))}
            onChange={(v) => set("contact_id", v)}
          />
        </Field>
        <Field
          label="Number"
          htmlFor="doc-number"
          error={errors.number}
          hint={isEdit ? undefined : "Leave blank to number automatically"}
        >
          <Input
            id="doc-number"
            value={form.number}
            maxLength={40}
            placeholder={kind === "invoice" ? "INV-0001" : "EST-0001"}
            aria-invalid={Boolean(errors.number) || undefined}
            onChange={(e) => set("number", e.target.value)}
          />
        </Field>
        <Field label="Issue date" htmlFor="doc-issue" error={errors.issue_date}>
          <Input
            id="doc-issue"
            type="date"
            value={form.issue_date}
            aria-invalid={Boolean(errors.issue_date) || undefined}
            onChange={(e) => set("issue_date", e.target.value)}
          />
        </Field>
        <Field label={kind === "invoice" ? "Due date" : "Valid until"} htmlFor="doc-due" error={errors.due_date}>
          <Input
            id="doc-due"
            type="date"
            value={form.due_date}
            min={form.issue_date || undefined}
            aria-invalid={Boolean(errors.due_date) || undefined}
            onChange={(e) => set("due_date", e.target.value)}
          />
        </Field>
        <Field label="Project" htmlFor="doc-project">
          <OptionSelect
            id="doc-project"
            nullable
            noneLabel="No project"
            placeholder="No project"
            value={form.project_id}
            options={projects.map((p) => ({ value: p.id, label: p.name, swatchClass: projectColorClass(p.color) }))}
            onChange={(v) => set("project_id", v)}
          />
        </Field>
        {kind === "invoice" ? (
          <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2 lg:col-span-4">
            <span className="text-xs text-muted-foreground">Payment terms</span>
            {TERMS.map((t) => {
              const due = form.issue_date ? format(addDays(parseISO(form.issue_date), t.days), "yyyy-MM-dd") : "";
              return (
                <button
                  key={t.label}
                  type="button"
                  disabled={!form.issue_date}
                  onClick={() => set("due_date", due)}
                  className={cn(
                    "h-6 rounded-md border px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50",
                    due && form.due_date === due && "border-primary/40 bg-primary/5 text-foreground",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="hidden grid-cols-[1fr_6rem_8rem_6rem_7rem_2.5rem] gap-3 border-b bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit price</span>
          <span className="text-right">Tax %</span>
          <span className="text-right">Amount</span>
          <span />
        </div>
        <ul className="divide-y">
          {form.lines.map((line, index) => {
            const amount = Math.round(toNumber(line.quantity) * toNumber(line.unit_price) * 100) / 100;
            return (
              <li
                key={line.key}
                className="grid grid-cols-2 gap-2 px-4 py-3 md:grid-cols-[1fr_6rem_8rem_6rem_7rem_2.5rem] md:items-start md:gap-3"
              >
                <div className="col-span-2 md:col-span-1">
                  <Input
                    aria-label={`Line ${index + 1} description`}
                    value={line.description}
                    maxLength={500}
                    placeholder="Item or service"
                    aria-invalid={Boolean(lineError(index, "description")) || undefined}
                    onChange={(e) => setLine(line.key, { description: e.target.value })}
                  />
                  {lineError(index, "description") ? (
                    <p className="mt-1 text-xs text-destructive">{lineError(index, "description")}</p>
                  ) : null}
                </div>
                <LineNumber
                  label="Qty"
                  value={line.quantity}
                  error={lineError(index, "quantity")}
                  onChange={(v) => setLine(line.key, { quantity: v })}
                />
                <LineNumber
                  label="Unit price"
                  value={line.unit_price}
                  placeholder="0.00"
                  error={lineError(index, "unit_price")}
                  onChange={(v) => setLine(line.key, { unit_price: v })}
                />
                <LineNumber
                  label="Tax %"
                  value={line.tax_rate}
                  error={lineError(index, "tax_rate")}
                  onChange={(v) => setLine(line.key, { tax_rate: v })}
                />
                <div className="flex h-9 items-center justify-end text-sm font-medium tabular-nums">
                  {formatCurrency(amount)}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground"
                    aria-label={`Remove line ${index + 1}`}
                    disabled={form.lines.length === 1}
                    onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== line.key) }))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-4 border-t px-4 py-4 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={form.lines.length >= 200}
              onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}
            >
              <Plus /> Add line
            </Button>
            {errors.items?.[0] ? <p className="text-xs text-destructive">{errors.items[0]}</p> : null}
          </div>
          <dl className="grid w-full max-w-xs gap-2 self-end text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="tabular-nums">{formatCurrency(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Tax</dt>
              <dd className="tabular-nums">{formatCurrency(totals.tax)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>
                <label htmlFor="doc-discount" className="text-muted-foreground">
                  Discount
                </label>
              </dt>
              <dd>
                <Input
                  id="doc-discount"
                  inputMode="decimal"
                  value={form.discount}
                  placeholder="0.00"
                  aria-invalid={Boolean(errors.discount) || totals.discountTooLarge || undefined}
                  className="h-8 w-28 text-right tabular-nums"
                  onChange={(e) => set("discount", e.target.value)}
                />
              </dd>
            </div>
            {totals.discountTooLarge || errors.discount ? (
              <p className="text-right text-xs text-destructive">
                {errors.discount?.[0] ?? "Discount is more than the subtotal plus tax"}
              </p>
            ) : null}
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatCurrency(totals.total)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Field label="Notes to client" htmlFor="doc-notes" error={errors.notes} hint="Shown on the document">
          <Textarea
            id="doc-notes"
            rows={3}
            value={form.notes}
            maxLength={5000}
            placeholder="Thank you for your business."
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
        <Field label="Terms" htmlFor="doc-terms" error={errors.terms} hint="Payment instructions, late fees, scope">
          <Textarea
            id="doc-terms"
            rows={3}
            value={form.terms}
            maxLength={5000}
            placeholder={kind === "invoice" ? "Bank transfer to …" : "This estimate is valid for 30 days."}
            onChange={(e) => set("terms", e.target.value)}
          />
        </Field>
      </section>
    </form>
  );
}

function LineNumber({
  label,
  value,
  placeholder,
  error,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-xs text-muted-foreground md:hidden">{label}</span>
      <Input
        aria-label={label}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        aria-invalid={Boolean(error) || undefined}
        className="text-right tabular-nums"
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <p className="mt-1 text-right text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
