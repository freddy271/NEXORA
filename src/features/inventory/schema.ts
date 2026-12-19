import { z } from "zod";

import { optionalId, optionalMoney, optionalText, requiredText } from "../shared/validation";
import { STOCK_ACTIONS } from "./options";

const MAX_QTY = 99_999_999_999;

const quantity = (label = "Quantity") =>
  z.coerce
    .number({ error: `Enter a ${label.toLowerCase()}` })
    .finite()
    .max(MAX_QTY, { error: `${label} is too large` })
    .transform((v) => Math.round(v * 1000) / 1000);

const optionalQty = z
  .union([z.literal(""), z.null(), z.coerce.number().min(0, { error: "Must be 0 or more" }).max(MAX_QTY)])
  .optional()
  .transform((v) => (v === "" || v === undefined || v === null ? null : Math.round(v * 1000) / 1000));

export const productInputSchema = z.object({
  name: requiredText(200, "Product name"),
  sku: optionalText(64),
  description: optionalText(5000),
  category: optionalText(100),
  unit: z.string().trim().min(1, { error: "Unit is required" }).max(20).default("pcs"),
  cost_price: optionalMoney.transform((v) => v ?? 0),
  sale_price: optionalMoney,
  reorder_point: optionalQty,
  reorder_quantity: optionalQty.refine((v) => v === null || v > 0, { error: "Must be more than 0" }),
  supplier_id: optionalId,
});
export type ProductInput = z.input<typeof productInputSchema>;

/** Optional opening stock when creating a product. */
export const openingStockSchema = z
  .object({
    quantity: optionalQty,
    location_id: optionalId,
  })
  .optional();
export type OpeningStockInput = z.input<typeof openingStockSchema>;

export const stockActionSchema = z
  .object({
    action: z.enum(STOCK_ACTIONS),
    product_id: z.uuid({ error: "Choose a product" }),
    location_id: z.uuid({ error: "Choose a location" }),
    to_location_id: optionalId,
    quantity: quantity().refine((v) => v >= 0, { error: "Must be 0 or more" }),
    unit_cost: optionalMoney,
    reference: optionalText(200),
    note: optionalText(2000),
  })
  .superRefine((v, ctx) => {
    if (v.action !== "count" && v.quantity <= 0) {
      ctx.addIssue({ code: "custom", path: ["quantity"], message: "Must be more than 0" });
    }
    if (v.action === "transfer") {
      if (!v.to_location_id) ctx.addIssue({ code: "custom", path: ["to_location_id"], message: "Choose where to move it" });
      else if (v.to_location_id === v.location_id)
        ctx.addIssue({ code: "custom", path: ["to_location_id"], message: "Choose a different location" });
    }
  });
export type StockActionInput = z.input<typeof stockActionSchema>;

export const locationInputSchema = z.object({
  name: requiredText(100, "Location name"),
  address: optionalText(1000),
  is_default: z.boolean().default(false),
});
export type LocationInput = z.input<typeof locationInputSchema>;
