/**
 * Client-side mirror of public.invoices_compute() for live totals in the
 * editor. The database recomputes on save and is authoritative.
 */

export interface LineInput {
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

/** Today as YYYY-MM-DD in local time. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineAmount(line: LineInput): number {
  return round2(line.quantity * line.unit_price);
}

export function lineTax(line: LineInput): number {
  return round2((lineAmount(line) * line.tax_rate) / 100);
}

export function computeTotals(lines: LineInput[], discount = 0) {
  const subtotal = round2(lines.reduce((s, l) => s + lineAmount(l), 0));
  const tax = round2(lines.reduce((s, l) => s + lineTax(l), 0));
  const total = Math.max(round2(subtotal + tax - discount), 0);
  return { subtotal, tax, discount, total, discountTooLarge: discount > subtotal + tax };
}

/** Balance still owed on an invoice. */
export function balanceDue(doc: { total: number; amount_paid: number }): number {
  return Math.max(round2(doc.total - doc.amount_paid), 0);
}

/** True for an invoice that is issued, unpaid and past its due date. */
export function isOverdue(
  doc: { kind: string; status: string; due_date: string | null },
  today: string = localToday(),
): boolean {
  return (
    doc.kind === "invoice" &&
    (doc.status === "sent" || doc.status === "partial") &&
    !!doc.due_date &&
    doc.due_date < today
  );
}

/** Percent change from `previous` to `current`, or null when there is no base. */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}
