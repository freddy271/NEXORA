import { z } from "zod";

import { idSchema, optionalDate, optionalId, optionalText, requiredText } from "../shared/validation";
import { ESTIMATE_STATUS, EXPENSE_CATEGORY, INVOICE_STATUS, PAYMENT_METHOD } from "./options";

const MAX_AMOUNT = 999_999_999_999;

const money = (label: string, { positive = false } = {}) =>
  z.coerce
    .number({ error: `Enter ${label}` })
    .refine((v) => Number.isFinite(v), { error: `Enter ${label}` })
    .refine((v) => (positive ? v > 0 : v >= 0), { error: positive ? "Must be more than 0" : "Must be 0 or more" })
    .refine((v) => v <= MAX_AMOUNT, { error: "Amount is too large" })
    .transform((v) => Math.round(v * 100) / 100);

const requiredDate = (label: string) => z.iso.date({ error: `Enter ${label}` });

export const lineItemSchema = z.object({
  description: requiredText(500, "Description"),
  quantity: z.coerce
    .number({ error: "Enter a quantity" })
    .gt(0, { error: "Must be more than 0" })
    .max(1_000_000_000, { error: "Quantity is too large" })
    .transform((v) => Math.round(v * 1000) / 1000),
  unit_price: money("a price"),
  tax_rate: z.coerce
    .number({ error: "Enter a tax rate" })
    .min(0, { error: "0 to 100" })
    .max(100, { error: "0 to 100" })
    .transform((v) => Math.round(v * 100) / 100),
});
export type LineItemInput = z.input<typeof lineItemSchema>;

export const documentInputSchema = z
  .object({
    number: z
      .string()
      .trim()
      .max(40, { error: "Must be 40 characters or fewer" })
      .transform((v) => (v === "" ? null : v))
      .nullish()
      .transform((v) => v ?? null),
    company_id: optionalId,
    contact_id: optionalId,
    project_id: optionalId,
    issue_date: requiredDate("an issue date"),
    due_date: optionalDate,
    discount: money("a discount").default(0),
    notes: optionalText(5000),
    terms: optionalText(5000),
    items: z
      .array(lineItemSchema)
      .min(1, { error: "Add at least one line item" })
      .max(200, { error: "Up to 200 line items" }),
  })
  .refine((d) => !d.due_date || d.due_date >= d.issue_date, {
    error: "Must be on or after the issue date",
    path: ["due_date"],
  });
export type DocumentInput = z.input<typeof documentInputSchema>;

export const invoiceStatusChangeSchema = z.object({
  id: idSchema,
  status: z.enum(INVOICE_STATUS.values).exclude(["partial", "paid"]),
});

export const estimateStatusChangeSchema = z.object({
  id: idSchema,
  status: z.enum(ESTIMATE_STATUS.values).exclude(["invoiced"]),
});

export const paymentInputSchema = z.object({
  invoice_id: optionalId,
  company_id: optionalId,
  amount: money("an amount", { positive: true }),
  received_on: requiredDate("the date received"),
  method: z.enum(PAYMENT_METHOD.values).default("bank_transfer"),
  reference: optionalText(200),
  notes: optionalText(2000),
});
export type PaymentInput = z.input<typeof paymentInputSchema>;

export const expenseInputSchema = z.object({
  spent_on: requiredDate("the date"),
  amount: money("an amount", { positive: true }),
  category: z.enum(EXPENSE_CATEGORY.values).default("other"),
  description: requiredText(300, "Description"),
  vendor: optionalText(200),
  payment_method: z
    .union([z.enum(PAYMENT_METHOD.values), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
  project_id: optionalId,
  notes: optionalText(2000),
});
export type ExpenseInput = z.input<typeof expenseInputSchema>;
