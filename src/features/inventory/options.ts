import { defineOptions } from "../shared/options";

/** Mirrors the stock_movements.type check in 20261219121000_inventory_employees.sql. */
export const MOVEMENT_TYPE = defineOptions([
  { value: "receive", label: "Received", tone: "green" },
  { value: "issue", label: "Issued", tone: "amber" },
  { value: "adjust", label: "Adjusted", tone: "violet" },
  { value: "transfer", label: "Transferred", tone: "blue" },
] as const);
export type MovementType = (typeof MOVEMENT_TYPE.values)[number];

/**
 * What the person is doing in the stock dialog. "count" is a stock count:
 * they enter what they counted and the server records the difference as an
 * adjustment.
 */
export const STOCK_ACTIONS = ["receive", "issue", "transfer", "count"] as const;
export type StockAction = (typeof STOCK_ACTIONS)[number];

export const STOCK_ACTION_LABEL: Record<StockAction, { title: string; verb: string; description: string }> = {
  receive: { title: "Receive stock", verb: "Receive", description: "Add stock from a delivery, purchase or return." },
  issue: { title: "Issue stock", verb: "Issue", description: "Remove stock that was sold, used or written off." },
  transfer: { title: "Transfer stock", verb: "Transfer", description: "Move stock from one location to another." },
  count: { title: "Count stock", verb: "Save count", description: "Enter what you counted. The difference is recorded as an adjustment." },
};

export const STOCK_STATUS = defineOptions([
  { value: "in_stock", label: "In stock", tone: "green" },
  { value: "low", label: "Low stock", tone: "amber" },
  { value: "out", label: "Out of stock", tone: "red" },
  { value: "untracked", label: "No reorder point", tone: "neutral" },
] as const);
export type StockStatus = (typeof STOCK_STATUS.values)[number];
