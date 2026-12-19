import { describe, expect, it } from "vitest";

import { balanceDue, computeTotals, isOverdue, lineAmount, lineTax, percentChange } from "./totals";

describe("invoice totals", () => {
  it("matches the database computation (see supabase/tests/rls_finance.sql)", () => {
    const t = computeTotals(
      [
        { quantity: 2, unit_price: 100, tax_rate: 10 },
        { quantity: 1, unit_price: 50.5, tax_rate: 0 },
      ],
      10,
    );
    expect(t).toEqual({ subtotal: 250.5, tax: 20, discount: 10, total: 260.5, discountTooLarge: false });
  });

  it("rounds each line to cents", () => {
    expect(lineAmount({ quantity: 3, unit_price: 0.335, tax_rate: 0 })).toBe(1.01);
    expect(lineTax({ quantity: 1, unit_price: 9.99, tax_rate: 8.25 })).toBe(0.82);
  });

  it("flags and clamps an oversized discount", () => {
    const t = computeTotals([{ quantity: 1, unit_price: 10, tax_rate: 0 }], 50);
    expect(t.total).toBe(0);
    expect(t.discountTooLarge).toBe(true);
  });
});

describe("helpers", () => {
  it("computes balance and overdue", () => {
    expect(balanceDue({ total: 100, amount_paid: 40.5 })).toBe(59.5);
    expect(isOverdue({ kind: "invoice", status: "sent", due_date: "2026-01-01" }, "2026-01-02")).toBe(true);
    expect(isOverdue({ kind: "invoice", status: "paid", due_date: "2026-01-01" }, "2026-01-02")).toBe(false);
    expect(isOverdue({ kind: "estimate", status: "sent", due_date: "2026-01-01" }, "2026-01-02")).toBe(false);
  });

  it("computes percent change", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(10, 0)).toBeNull();
  });
});
