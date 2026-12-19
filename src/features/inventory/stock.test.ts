import { describe, expect, it } from "vitest";

import { inventoryTotals, needsReorder, stockStatus, suggestedReorderQty, withStock } from "./stock";
import type { Product } from "./types";

const base: Product = {
  id: "p1",
  workspace_id: "w",
  supplier_id: null,
  sku: null,
  name: "Widget",
  description: null,
  category: null,
  unit: "pcs",
  cost_price: 2.5,
  sale_price: null,
  reorder_point: 5,
  reorder_quantity: null,
  is_active: true,
  created_at: "",
  updated_at: "",
};

describe("stock status", () => {
  it("classifies stock against the reorder point", () => {
    expect(stockStatus(0, 5)).toBe("out");
    expect(stockStatus(5, 5)).toBe("low");
    expect(stockStatus(6, 5)).toBe("in_stock");
    expect(stockStatus(3, null)).toBe("untracked");
  });
});

describe("withStock", () => {
  it("sums locations, values at cost and avoids float noise", () => {
    const [p] = withStock(
      [base],
      [
        { product_id: "p1", location_id: "a", quantity: 0.1 },
        { product_id: "p1", location_id: "b", quantity: 0.2 },
        { product_id: "other", location_id: "a", quantity: 9 },
      ],
    );
    expect(p!.onHand).toBe(0.3);
    expect(p!.value).toBe(0.75);
    expect(p!.byLocation).toEqual({ a: 0.1, b: 0.2 });
    expect(p!.status).toBe("low");
  });

  it("totals only active products", () => {
    const products = withStock(
      [base, { ...base, id: "p2", is_active: false }, { ...base, id: "p3", reorder_point: null }],
      [
        { product_id: "p1", location_id: "a", quantity: 4 },
        { product_id: "p2", location_id: "a", quantity: 100 },
      ],
    );
    const totals = inventoryTotals(products);
    expect(totals).toMatchObject({ value: 10, active: 2, low: 1, out: 1, needsReorder: 1 });
  });
});

describe("reorder", () => {
  it("prefers the reorder quantity, else refills to twice the reorder point", () => {
    expect(suggestedReorderQty({ onHand: 2, reorder_point: 5, reorder_quantity: 50 })).toBe(50);
    expect(suggestedReorderQty({ onHand: 2, reorder_point: 5, reorder_quantity: null })).toBe(8);
    expect(suggestedReorderQty({ onHand: 2, reorder_point: null, reorder_quantity: null })).toBeNull();
  });

  it("ignores archived products and untracked items that are out", () => {
    expect(needsReorder({ status: "low", is_active: false, reorder_point: 5 })).toBe(false);
    expect(needsReorder({ status: "out", is_active: true, reorder_point: null })).toBe(false);
    expect(needsReorder({ status: "out", is_active: true, reorder_point: 0 })).toBe(true);
  });
});
