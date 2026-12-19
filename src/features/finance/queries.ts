import "server-only";

import type { ModuleContext } from "../shared/context";
import type { DocumentKind } from "./options";
import type { Expense, FinanceDocument, FinanceOverview, LineItem, OpenInvoiceRef, Payment } from "./types";

const DOCUMENT_COLUMNS =
  "id, workspace_id, kind, number, status, company_id, contact_id, project_id, estimate_id, issue_date, due_date, currency, discount, subtotal, tax_total, total, amount_paid, notes, terms, sent_at, paid_at, created_at, updated_at";
const ITEM_COLUMNS = "id, invoice_id, position, description, quantity, unit_price, tax_rate, amount";
const PAYMENT_COLUMNS =
  "id, workspace_id, invoice_id, company_id, amount, currency, received_on, method, reference, notes, created_at";
const EXPENSE_COLUMNS =
  "id, workspace_id, spent_on, amount, currency, category, description, vendor, payment_method, project_id, notes, created_at";

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Failed to load ${what}: ${result.error.message}`);
  return result.data as T;
}

// Postgres numerics arrive as strings or numbers depending on size; normalize.
const num = (v: unknown) => Number(v ?? 0);

export function normalizeDocument(d: Record<string, unknown>): FinanceDocument {
  return {
    ...(d as unknown as FinanceDocument),
    discount: num(d.discount),
    subtotal: num(d.subtotal),
    tax_total: num(d.tax_total),
    total: num(d.total),
    amount_paid: num(d.amount_paid),
  };
}

const normalizeItem = (i: Record<string, unknown>): LineItem => ({
  ...(i as unknown as LineItem),
  quantity: num(i.quantity),
  unit_price: num(i.unit_price),
  tax_rate: num(i.tax_rate),
  amount: num(i.amount),
});

export const normalizePayment = (p: Record<string, unknown>): Payment => ({
  ...(p as unknown as Payment),
  amount: num(p.amount),
});
export const normalizeExpense = (e: Record<string, unknown>): Expense => ({
  ...(e as unknown as Expense),
  amount: num(e.amount),
});

export async function listDocuments(
  { supabase, workspaceId }: ModuleContext,
  kind: DocumentKind,
  filter: { companyId?: string; projectId?: string; limit?: number } = {},
) {
  let q = supabase.from("invoices").select(DOCUMENT_COLUMNS).eq("workspace_id", workspaceId).eq("kind", kind);
  if (filter.companyId) q = q.eq("company_id", filter.companyId);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  const res = await q
    .order("issue_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 1000);
  return (must(res, kind === "invoice" ? "invoices" : "estimates") ?? []).map(normalizeDocument);
}

export async function getDocument({ supabase, workspaceId }: ModuleContext, kind: DocumentKind, id: string) {
  const [doc, items] = await Promise.all([
    supabase
      .from("invoices")
      .select(DOCUMENT_COLUMNS)
      .eq("workspace_id", workspaceId)
      .eq("kind", kind)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("invoice_items")
      .select(ITEM_COLUMNS)
      .eq("workspace_id", workspaceId)
      .eq("invoice_id", id)
      .order("position"),
  ]);
  const row = must(doc, kind);
  if (!row) return null;
  return { document: normalizeDocument(row), items: (must(items, "line items") ?? []).map(normalizeItem) };
}

/** The invoice created from an estimate, if any. */
export async function getInvoiceForEstimate({ supabase, workspaceId }: ModuleContext, estimateId: string) {
  const res = await supabase
    .from("invoices")
    .select("id, number")
    .eq("workspace_id", workspaceId)
    .eq("estimate_id", estimateId)
    .limit(1)
    .maybeSingle();
  return must(res, "invoice") as { id: string; number: string } | null;
}

/** Invoices that can still take a payment (sent or partially paid), for pickers. */
export async function listOpenInvoices({ supabase, workspaceId }: ModuleContext): Promise<OpenInvoiceRef[]> {
  const res = await supabase
    .from("invoices")
    .select("id, number, company_id, total, amount_paid, due_date")
    .eq("workspace_id", workspaceId)
    .eq("kind", "invoice")
    .in("status", ["draft", "sent", "partial"])
    .order("issue_date", { ascending: false })
    .limit(500);
  return (must(res, "open invoices") ?? []).map((r) => ({
    ...r,
    total: num(r.total),
    amount_paid: num(r.amount_paid),
  }));
}

/** Invoice numbers by id, to label payments. */
export async function getInvoiceNumbers({ supabase, workspaceId }: ModuleContext, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const res = await supabase.from("invoices").select("id, number").eq("workspace_id", workspaceId).in("id", ids);
  return new Map((must(res, "invoice numbers") ?? []).map((r) => [r.id, r.number]));
}

export async function listPayments(
  { supabase, workspaceId }: ModuleContext,
  filter: { invoiceId?: string; companyId?: string; limit?: number } = {},
) {
  let q = supabase.from("payments").select(PAYMENT_COLUMNS).eq("workspace_id", workspaceId);
  if (filter.invoiceId) q = q.eq("invoice_id", filter.invoiceId);
  if (filter.companyId) q = q.eq("company_id", filter.companyId);
  const res = await q
    .order("received_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 2000);
  return (must(res, "payments") ?? []).map(normalizePayment);
}

export async function listExpenses(
  { supabase, workspaceId }: ModuleContext,
  filter: { projectId?: string; limit?: number } = {},
) {
  let q = supabase.from("expenses").select(EXPENSE_COLUMNS).eq("workspace_id", workspaceId);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  const res = await q
    .order("spent_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 2000);
  return (must(res, "expenses") ?? []).map(normalizeExpense);
}

const EMPTY_OVERVIEW: FinanceOverview = {
  income_this_month: 0,
  income_last_month: 0,
  income_ytd: 0,
  expenses_this_month: 0,
  expenses_last_month: 0,
  expenses_ytd: 0,
  outstanding_total: 0,
  outstanding_count: 0,
  overdue_total: 0,
  overdue_count: 0,
  open_estimates_total: 0,
  open_estimates_count: 0,
  monthly: [],
  expenses_by_category_ytd: [],
};

export async function getFinanceOverview(
  { supabase, workspaceId }: ModuleContext,
  months = 12,
): Promise<FinanceOverview> {
  const res = await supabase.rpc("finance_overview", { p_workspace_id: workspaceId, p_months: months });
  const raw = (must(res, "finance overview") ?? {}) as Record<string, unknown>;
  const out = { ...EMPTY_OVERVIEW } as Record<string, unknown>;
  for (const key of Object.keys(EMPTY_OVERVIEW)) {
    if (key === "monthly" || key === "expenses_by_category_ytd") continue;
    out[key] = num(raw[key]);
  }
  out.monthly = ((raw.monthly as Record<string, unknown>[] | undefined) ?? []).map((m) => ({
    month: String(m.month),
    income: num(m.income),
    expenses: num(m.expenses),
  }));
  out.expenses_by_category_ytd = ((raw.expenses_by_category_ytd as Record<string, unknown>[] | undefined) ?? []).map(
    (c) => ({
      category: c.category,
      amount: num(c.amount),
    }),
  );
  return out as unknown as FinanceOverview;
}
