import type { DocumentKind, EstimateStatus, ExpenseCategory, InvoiceStatus, PaymentMethod } from "./options";

/** Row shapes for the tables in 20261219120000_finance.sql (numerics normalized to numbers). */

export interface FinanceDocument {
  id: string;
  workspace_id: string;
  kind: DocumentKind;
  number: string;
  status: InvoiceStatus | EstimateStatus;
  company_id: string | null;
  contact_id: string | null;
  project_id: string | null;
  estimate_id: string | null;
  issue_date: string;
  due_date: string | null;
  currency: string;
  discount: number;
  subtotal: number;
  tax_total: number;
  total: number;
  amount_paid: number;
  notes: string | null;
  terms: string | null;
  sent_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LineItem {
  id: string;
  invoice_id: string;
  position: number;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  amount: number;
}

export interface Payment {
  id: string;
  workspace_id: string;
  invoice_id: string | null;
  company_id: string | null;
  amount: number;
  currency: string;
  received_on: string;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  workspace_id: string;
  spent_on: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  description: string;
  vendor: string | null;
  payment_method: PaymentMethod | null;
  project_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface FinanceOverview {
  income_this_month: number;
  income_last_month: number;
  income_ytd: number;
  expenses_this_month: number;
  expenses_last_month: number;
  expenses_ytd: number;
  outstanding_total: number;
  outstanding_count: number;
  overdue_total: number;
  overdue_count: number;
  open_estimates_total: number;
  open_estimates_count: number;
  monthly: { month: string; income: number; expenses: number }[];
  expenses_by_category_ytd: { category: ExpenseCategory; amount: number }[];
}

/** Invoice reference used by pickers (e.g. applying a payment). */
export type OpenInvoiceRef = Pick<
  FinanceDocument,
  "id" | "number" | "company_id" | "total" | "amount_paid" | "due_date"
>;
