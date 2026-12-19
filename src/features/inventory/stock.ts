import type { StockStatus } from "./options";
import type { Product, ProductWithStock, StockLevel } from "./types";

/** Quantities are numeric(14,3); round to avoid floating point noise. */
export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function stockStatus(onHand: number, reorderPoint: number | null): StockStatus {
  if (onHand <= 0) return "out";
  if (reorderPoint === null) return "untracked";
  return onHand <= reorderPoint ? "low" : "in_stock";
}

/** True when a product needs reordering (at or below its reorder point, or out). */
export function needsReorder(p: Pick<ProductWithStock, "status" | "is_active" | "reorder_point">): boolean {
  if (!p.is_active) return false;
  return p.status === "low" || (p.status === "out" && p.reorder_point !== null);
}

export function withStock(products: Product[], levels: StockLevel[]): ProductWithStock[] {
  const byProduct = new Map<string, Record<string, number>>();
  for (const l of levels) {
    const entry = byProduct.get(l.product_id) ?? {};
    entry[l.location_id] = roundQty((entry[l.location_id] ?? 0) + l.quantity);
    byProduct.set(l.product_id, entry);
  }
  return products.map((p) => {
    const byLocation = byProduct.get(p.id) ?? {};
    const onHand = roundQty(Object.values(byLocation).reduce((a, b) => a + b, 0));
    return {
      ...p,
      onHand,
      value: Math.round(onHand * p.cost_price * 100) / 100,
      byLocation,
      status: stockStatus(onHand, p.reorder_point),
    };
  });
}

export function inventoryTotals(products: ProductWithStock[]) {
  let value = 0;
  let low = 0;
  let out = 0;
  let active = 0;
  for (const p of products) {
    if (!p.is_active) continue;
    active += 1;
    value += p.value;
    if (p.status === "low") low += 1;
    if (p.status === "out") out += 1;
  }
  return { value: Math.round(value * 100) / 100, active, low, out, needsReorder: products.filter(needsReorder).length };
}

/** Suggested reorder quantity: the product's reorder quantity, or enough to get back above the reorder point. */
export function suggestedReorderQty(p: Pick<ProductWithStock, "onHand" | "reorder_point" | "reorder_quantity">): number | null {
  if (p.reorder_quantity) return p.reorder_quantity;
  if (p.reorder_point === null) return null;
  const qty = roundQty(p.reorder_point * 2 - p.onHand);
  return qty > 0 ? qty : null;
}

export function formatQty(value: number, unit?: string): string {
  const n = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(value);
  return unit ? `${n} ${unit}` : n;
}
