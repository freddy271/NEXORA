/**
 * Finance enumerations. Mirror the check constraints in
 * supabase/migrations/20261219120000_finance.sql.
 */
import { defineOptions } from "../shared/options";

export const INVOICE_STATUS = defineOptions([
  { value: "draft", label: "Draft", tone: "slate" },
  { value: "sent", label: "Sent", tone: "blue" },
  { value: "partial", label: "Partially paid", tone: "violet" },
  { value: "paid", label: "Paid", tone: "green" },
  { value: "void", label: "Void", tone: "neutral" },
] as const);
export type InvoiceStatus = (typeof INVOICE_STATUS.values)[number];

/** Shown instead of the stored status for open invoices past their due date. */
export const OVERDUE_OPTION = { value: "overdue", label: "Overdue", tone: "red" } as const;

export const ESTIMATE_STATUS = defineOptions([
  { value: "draft", label: "Draft", tone: "slate" },
  { value: "sent", label: "Sent", tone: "blue" },
  { value: "accepted", label: "Accepted", tone: "green" },
  { value: "declined", label: "Declined", tone: "red" },
  { value: "invoiced", label: "Invoiced", tone: "violet" },
] as const);
export type EstimateStatus = (typeof ESTIMATE_STATUS.values)[number];

export const PAYMENT_METHOD = defineOptions([
  { value: "bank_transfer", label: "Bank transfer", tone: "neutral" },
  { value: "card", label: "Card", tone: "neutral" },
  { value: "cash", label: "Cash", tone: "neutral" },
  { value: "check", label: "Check", tone: "neutral" },
  { value: "paypal", label: "PayPal", tone: "neutral" },
  { value: "stripe", label: "Stripe", tone: "neutral" },
  { value: "other", label: "Other", tone: "neutral" },
] as const);
export type PaymentMethod = (typeof PAYMENT_METHOD.values)[number];

export const EXPENSE_CATEGORY = defineOptions([
  { value: "advertising", label: "Advertising & marketing", tone: "violet" },
  { value: "software", label: "Software & subscriptions", tone: "blue" },
  { value: "office", label: "Office & supplies", tone: "slate" },
  { value: "rent", label: "Rent", tone: "amber" },
  { value: "utilities", label: "Utilities", tone: "amber" },
  { value: "travel", label: "Travel", tone: "blue" },
  { value: "meals", label: "Meals", tone: "amber" },
  { value: "payroll", label: "Payroll", tone: "green" },
  { value: "contractors", label: "Contractors", tone: "green" },
  { value: "professional_services", label: "Professional services", tone: "violet" },
  { value: "equipment", label: "Equipment", tone: "slate" },
  { value: "insurance", label: "Insurance", tone: "slate" },
  { value: "taxes", label: "Taxes & licenses", tone: "red" },
  { value: "bank_fees", label: "Bank fees", tone: "neutral" },
  { value: "other", label: "Other", tone: "neutral" },
] as const);
export type ExpenseCategory = (typeof EXPENSE_CATEGORY.values)[number];

export type DocumentKind = "invoice" | "estimate";

export const KIND_LABEL: Record<DocumentKind, { one: string; many: string; path: string }> = {
  invoice: { one: "Invoice", many: "Invoices", path: "/finance/invoices" },
  estimate: { one: "Estimate", many: "Estimates", path: "/finance/estimates" },
};
