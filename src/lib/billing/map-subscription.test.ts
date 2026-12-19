import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { mapSubscription } from "./map-subscription";

function sub(overrides: Partial<Stripe.Subscription> = {}, lookupKey: string | null = "nexora_business_monthly") {
  return {
    id: "sub_123",
    customer: "cus_123",
    status: "active",
    cancel_at_period_end: false,
    cancel_at: null,
    trial_end: null,
    items: {
      data: [{ current_period_end: 1_800_000_000, price: { id: "price_123", lookup_key: lookupKey } }],
    },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

describe("mapSubscription", () => {
  const now = new Date("2026-12-19T00:00:00Z");

  it("maps an active subscription", () => {
    expect(mapSubscription(sub(), "ws_1", now)).toEqual({
      workspace_id: "ws_1",
      stripe_customer_id: "cus_123",
      stripe_subscription_id: "sub_123",
      stripe_price_id: "price_123",
      plan: "business",
      status: "active",
      current_period_end: new Date(1_800_000_000 * 1000).toISOString(),
      cancel_at_period_end: false,
      cancel_at: null,
      trial_end: null,
      updated_at: now.toISOString(),
    });
  });

  it("accepts an expanded customer object", () => {
    const row = mapSubscription(sub({ customer: { id: "cus_x" } as Stripe.Customer }), "ws_1", now);
    expect(row.stripe_customer_id).toBe("cus_x");
  });

  it("never grants a paid plan for an unknown price", () => {
    expect(mapSubscription(sub({}, "someone_elses_price"), "ws_1", now).plan).toBe("free");
  });

  it("fails closed on an unknown status", () => {
    expect(mapSubscription(sub({ status: "something_new" as Stripe.Subscription.Status }), "ws_1", now).status).toBe("incomplete");
  });

  it("records pending cancellation", () => {
    const row = mapSubscription(sub({ cancel_at_period_end: true, cancel_at: 1_800_000_000 }), "ws_1", now);
    expect(row.cancel_at_period_end).toBe(true);
    expect(row.cancel_at).not.toBeNull();
  });
});
