"use server";

import type { PostgrestError } from "@supabase/supabase-js";
import { addDays, format } from "date-fns";
import { revalidatePath } from "next/cache";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkFeature } from "../shared/billing";
import { canWrite, getModuleContext, type ModuleContext } from "../shared/context";
import { idSchema } from "../shared/validation";
import { KIND_LABEL, type DocumentKind } from "./options";
import { normalizeExpense, normalizePayment } from "./queries";
import {
  documentInputSchema,
  estimateStatusChangeSchema,
  expenseInputSchema,
  invoiceStatusChangeSchema,
  paymentInputSchema,
  type DocumentInput,
  type ExpenseInput,
  type PaymentInput,
} from "./schema";
import type { Expense, Payment } from "./types";

const NO_PERMISSION = "You have view-only access to this workspace.";

/** Messages raised by the finance triggers that are safe and useful to show. */
const TRIGGER_MESSAGES = [
  "Payment is more than the balance due",
  "Payments can only be applied to invoices",
  "This invoice is void",
  "Remove the payments on this invoice before voiding it",
  "Discount cannot be more than the subtotal plus tax",
];

function fromFinanceError(error: PostgrestError, entity: string): ActionResult<never> {
  if (error.code === "23514" && TRIGGER_MESSAGES.includes(error.message)) return fail(`${error.message}.`);
  if (error.code === "23505") return fail(`That ${entity} number is already used. Choose another or leave it blank.`);
  if (error.code === "P0002") return fail(`This ${entity} was not found.`);
  return fromDbError(error, entity);
}

function revalidateFinance(paths: (string | false | null | undefined)[] = []) {
  revalidatePath("/finance", "layout");
  revalidatePath("/dashboard");
  for (const p of paths) if (p) revalidatePath(p);
}

async function writerContext(): Promise<ModuleContext | null> {
  const ctx = await getModuleContext();
  return canWrite(ctx.role) ? ctx : null;
}

// ---------------------------------------------------------------------------
// Invoices and estimates (Pro and above)
// ---------------------------------------------------------------------------

export async function saveDocument(
  kind: DocumentKind,
  id: string | null,
  input: DocumentInput,
): Promise<ActionResult<{ id: string }>> {
  if (kind !== "invoice" && kind !== "estimate") return fail("Invalid document type.");
  if (id !== null && !idSchema.safeParse(id).success) return fail(`Invalid ${kind}.`);
  const parsed = documentInputSchema.safeParse(input);
  if (!parsed.success) {
    // Keep nested paths (items.2.unit_price) so the editor can mark the right cell.
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    const formError = fieldErrors.form?.[0] ?? fieldErrors.items?.[0];
    return fail(formError ?? "Please check the highlighted fields.", fieldErrors);
  }
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("invoices");
  if (locked) return locked;

  const { items, ...fields } = parsed.data;
  const { data, error } = await ctx.supabase.rpc("save_invoice", {
    p_workspace_id: ctx.workspaceId,
    p_id: id,
    p_kind: kind,
    p_fields: fields,
    p_items: items,
  });
  if (error) return fromFinanceError(error, kind);
  revalidateFinance([fields.company_id && `/crm/companies/${fields.company_id}`]);
  return ok({ id: data });
}

export async function setInvoiceStatus(input: {
  id: string;
  status: "draft" | "sent" | "void";
}): Promise<ActionResult<null>> {
  const parsed = invoiceStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid status change.");
  return updateStatus("invoice", parsed.data.id, parsed.data.status);
}

export async function setEstimateStatus(input: {
  id: string;
  status: "draft" | "sent" | "accepted" | "declined";
}): Promise<ActionResult<null>> {
  const parsed = estimateStatusChangeSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid status change.");
  return updateStatus("estimate", parsed.data.id, parsed.data.status);
}

async function updateStatus(kind: DocumentKind, id: string, status: string): Promise<ActionResult<null>> {
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("invoices");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("invoices")
    .update({ status })
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .eq("kind", kind)
    .select("id, company_id")
    .maybeSingle();
  if (error) return fromFinanceError(error, kind);
  if (!data) return fail(`This ${kind} was not found.`);
  revalidateFinance([`${KIND_LABEL[kind].path}/${id}`, data.company_id && `/crm/companies/${data.company_id}`]);
  return ok(null);
}

/** Create a draft invoice from an estimate's lines and mark the estimate invoiced. */
export async function convertEstimate(estimateId: string): Promise<ActionResult<{ id: string }>> {
  if (!idSchema.safeParse(estimateId).success) return fail("Invalid estimate.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("invoices");
  if (locked) return locked;

  const [{ data: estimate, error: estError }, { data: items, error: itemsError }, { data: existing }] =
    await Promise.all([
      ctx.supabase
        .from("invoices")
        .select("id, status, company_id, contact_id, project_id, discount, notes, terms")
        .eq("id", estimateId)
        .eq("workspace_id", ctx.workspaceId)
        .eq("kind", "estimate")
        .maybeSingle(),
      ctx.supabase
        .from("invoice_items")
        .select("description, quantity, unit_price, tax_rate")
        .eq("invoice_id", estimateId)
        .eq("workspace_id", ctx.workspaceId)
        .order("position"),
      ctx.supabase
        .from("invoices")
        .select("id")
        .eq("workspace_id", ctx.workspaceId)
        .eq("estimate_id", estimateId)
        .limit(1)
        .maybeSingle(),
    ]);
  if (estError || itemsError) return fromFinanceError((estError ?? itemsError)!, "estimate");
  if (!estimate) return fail("This estimate was not found.");
  if (existing) return ok({ id: existing.id });
  if (estimate.status === "declined") return fail("This estimate was declined. Reopen it before invoicing.");
  if (!items?.length) return fail("Add line items to the estimate first.");

  const today = new Date();
  const issue = format(today, "yyyy-MM-dd");
  const due = format(addDays(today, 30), "yyyy-MM-dd");
  const { data: invoiceId, error } = await ctx.supabase.rpc("save_invoice", {
    p_workspace_id: ctx.workspaceId,
    p_id: null,
    p_kind: "invoice",
    p_fields: {
      company_id: estimate.company_id,
      contact_id: estimate.contact_id,
      project_id: estimate.project_id,
      estimate_id: estimate.id,
      issue_date: issue,
      due_date: due,
      discount: Number(estimate.discount),
      notes: estimate.notes,
      terms: estimate.terms,
    },
    p_items: items,
  });
  if (error) return fromFinanceError(error, "invoice");

  const { error: statusError } = await ctx.supabase
    .from("invoices")
    .update({ status: "invoiced" })
    .eq("id", estimate.id)
    .eq("workspace_id", ctx.workspaceId);
  if (statusError) console.error("[finance] mark estimate invoiced:", statusError.message);

  revalidateFinance([`/finance/estimates/${estimate.id}`]);
  return ok({ id: invoiceId });
}

export async function deleteDocument(kind: DocumentKind, id: string): Promise<ActionResult<null>> {
  if (kind !== "invoice" && kind !== "estimate") return fail("Invalid document type.");
  if (!idSchema.safeParse(id).success) return fail(`Invalid ${kind}.`);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("invoices")
    .delete()
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .eq("kind", kind)
    .select("id, company_id")
    .maybeSingle();
  if (error) return fromFinanceError(error, kind);
  if (!data) return fail(`This ${kind} was not found or was already deleted.`);
  revalidateFinance([data.company_id && `/crm/companies/${data.company_id}`]);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Payments (every plan)
// ---------------------------------------------------------------------------

export async function savePayment(id: string | null, input: PaymentInput): Promise<ActionResult<Payment>> {
  if (id !== null && !idSchema.safeParse(id).success) return fail("Invalid payment.");
  const parsed = paymentInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const query = id
    ? ctx.supabase.from("payments").update(parsed.data).eq("id", id).eq("workspace_id", ctx.workspaceId)
    : ctx.supabase.from("payments").insert({ ...parsed.data, workspace_id: ctx.workspaceId });
  const { data, error } = await query.select().single();
  if (error) return fromFinanceError(error, "payment");
  revalidateFinance([data.company_id && `/crm/companies/${data.company_id}`]);
  return ok(normalizePayment(data));
}

export async function deletePayment(id: string): Promise<ActionResult<null>> {
  if (!idSchema.safeParse(id).success) return fail("Invalid payment.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("payments")
    .delete()
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, company_id")
    .maybeSingle();
  if (error) return fromFinanceError(error, "payment");
  if (!data) return fail("This payment was not found or was already deleted.");
  revalidateFinance([data.company_id && `/crm/companies/${data.company_id}`]);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Expenses (every plan)
// ---------------------------------------------------------------------------

export async function saveExpense(id: string | null, input: ExpenseInput): Promise<ActionResult<Expense>> {
  if (id !== null && !idSchema.safeParse(id).success) return fail("Invalid expense.");
  const parsed = expenseInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const query = id
    ? ctx.supabase.from("expenses").update(parsed.data).eq("id", id).eq("workspace_id", ctx.workspaceId)
    : ctx.supabase.from("expenses").insert({ ...parsed.data, workspace_id: ctx.workspaceId });
  const { data, error } = await query.select().single();
  if (error) return fromFinanceError(error, "expense");
  revalidateFinance([data.project_id && `/projects/${data.project_id}`]);
  return ok(normalizeExpense(data));
}

export async function deleteExpense(id: string): Promise<ActionResult<null>> {
  if (!idSchema.safeParse(id).success) return fail("Invalid expense.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("expenses")
    .delete()
    .eq("id", id)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return fromFinanceError(error, "expense");
  if (!data) return fail("This expense was not found or was already deleted.");
  revalidateFinance();
  return ok(null);
}
