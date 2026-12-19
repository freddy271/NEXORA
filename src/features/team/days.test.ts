import { describe, expect, it } from "vitest";

import { allowanceUsed, countWorkdays, outOn } from "./days";

describe("countWorkdays", () => {
  it("counts weekdays inclusively", () => {
    expect(countWorkdays("2027-01-04", "2027-01-08")).toBe(5); // Mon–Fri
    expect(countWorkdays("2027-01-08", "2027-01-11")).toBe(2); // Fri–Mon
    expect(countWorkdays("2027-01-09", "2027-01-10")).toBe(0); // weekend
    expect(countWorkdays("2027-01-10", "2027-01-04")).toBe(0); // reversed
  });
});

describe("time off", () => {
  const reqs = [
    { type: "vacation" as const, status: "approved" as const, start_date: "2027-01-04", end_date: "2027-01-08", days: 5 },
    { type: "sick" as const, status: "approved" as const, start_date: "2027-02-01", end_date: "2027-02-01", days: 1 },
    { type: "vacation" as const, status: "pending" as const, start_date: "2027-03-01", end_date: "2027-03-02", days: 2 },
    { type: "personal" as const, status: "approved" as const, start_date: "2026-12-30", end_date: "2027-01-02", days: 0.5 },
  ];

  it("finds who is out on a date", () => {
    expect(outOn(reqs, "2027-01-06")).toHaveLength(1);
    expect(outOn(reqs, "2027-03-01")).toHaveLength(0);
  });

  it("counts only approved allowance types by start year", () => {
    expect(allowanceUsed(reqs, 2027)).toBe(5);
    expect(allowanceUsed(reqs, 2026)).toBe(0.5);
  });
});
