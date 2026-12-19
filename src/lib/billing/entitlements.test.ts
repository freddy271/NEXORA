import { describe, expect, it } from "vitest";
import { effectivePlan, hasFeature, isWithinLimit, minimumPlanFor } from "./entitlements";
import { planFromLookupKey, formatPrice, PLANS } from "./plans";

describe("effectivePlan", () => {
  it("defaults to free with no record", () => {
    expect(effectivePlan(null)).toBe("free");
  });
  it.each(["active", "trialing", "past_due"])("keeps the paid plan when %s", (status) => {
    expect(effectivePlan({ plan: "business", status, current_period_end: null })).toBe("business");
  });
  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", null])(
    "drops to free when %s",
    (status) => {
      expect(effectivePlan({ plan: "pro", status, current_period_end: null })).toBe("free");
    },
  );
  it("ignores unknown plan ids", () => {
    expect(effectivePlan({ plan: "platinum", status: "active", current_period_end: null })).toBe("free");
  });
});

describe("features and limits", () => {
  it("gates features by tier", () => {
    expect(hasFeature("free", "crm")).toBe(false);
    expect(hasFeature("pro", "crm")).toBe(true);
    expect(hasFeature("pro", "inventory")).toBe(false);
    expect(hasFeature("business", "inventory")).toBe(true);
    expect(hasFeature("enterprise", "auditLog")).toBe(true);
  });
  it("each tier includes everything from the tier below", () => {
    expect(PLANS.business.features).toEqual(expect.arrayContaining([...PLANS.pro.features]));
    expect(PLANS.enterprise.features).toEqual(expect.arrayContaining([...PLANS.business.features]));
  });
  it("finds the minimum plan", () => {
    expect(minimumPlanFor("crm")).toBe("pro");
    expect(minimumPlanFor("aiAssistant")).toBe("business");
    expect(minimumPlanFor("apiAccess")).toBe("enterprise");
  });
  it("checks limits, with null as unlimited", () => {
    expect(isWithinLimit("free", "members", 1)).toBe(true);
    expect(isWithinLimit("free", "members", 2)).toBe(false);
    expect(isWithinLimit("enterprise", "members", 10_000)).toBe(true);
  });
});

describe("plans helpers", () => {
  it("maps lookup keys to plans", () => {
    expect(planFromLookupKey("nexora_pro_monthly")).toBe("pro");
    expect(planFromLookupKey("nope")).toBeNull();
    expect(planFromLookupKey(null)).toBeNull();
  });
  it("formats prices", () => {
    expect(formatPrice(999)).toBe("$9.99");
    expect(formatPrice(0)).toBe("$0");
  });
});
