import { describe, expect, it } from "vitest";
import { shouldApplySubscription } from "./sync-rules";

describe("shouldApplySubscription", () => {
  it("applies when there is no stored subscription", () => {
    expect(shouldApplySubscription(null, { id: "sub_1", status: "active" })).toBe(true);
    expect(shouldApplySubscription({ stripe_subscription_id: null, status: null }, { id: "sub_1", status: "active" })).toBe(true);
  });
  it("applies updates to the same subscription, including cancellation", () => {
    expect(shouldApplySubscription({ stripe_subscription_id: "sub_1", status: "active" }, { id: "sub_1", status: "canceled" })).toBe(true);
  });
  it("ignores a late cancel of an old subscription when a new one is live", () => {
    expect(shouldApplySubscription({ stripe_subscription_id: "sub_2", status: "active" }, { id: "sub_1", status: "canceled" })).toBe(false);
  });
  it("lets a new live subscription replace an ended one", () => {
    expect(shouldApplySubscription({ stripe_subscription_id: "sub_1", status: "canceled" }, { id: "sub_2", status: "active" })).toBe(true);
  });
});
