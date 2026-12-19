import { describe, expect, it } from "vitest";

import { inRange, percentChange, seriesPoints, topRows } from "./aggregate";
import { bucketKeys, parseRange } from "./range";

const today = new Date(2026, 11, 19); // Dec 19, 2026 (a Saturday)

describe("parseRange", () => {
  it("defaults to the last 30 days with a matching previous period", () => {
    const { range, downgraded } = parseRange({}, { advanced: false, today });
    expect(downgraded).toBe(false);
    expect(range).toMatchObject({ from: "2026-11-20", to: "2026-12-19", days: 30, bucket: "day" });
    expect(range.previous).toEqual({ from: "2026-10-21", to: "2026-11-19" });
  });

  it("falls back when the plan lacks advanced analytics", () => {
    expect(parseRange({ range: "12m" }, { advanced: false, today })).toMatchObject({ downgraded: true, range: { preset: "30d" } });
    expect(parseRange({ range: "custom", from: "2025-01-01", to: "2025-02-01" }, { advanced: false, today }).downgraded).toBe(true);
  });

  it("supports year ranges and custom ranges on advanced plans", () => {
    expect(parseRange({ range: "12m" }, { advanced: true, today }).range).toMatchObject({ from: "2025-12-20", to: "2026-12-19", bucket: "month" });
    expect(parseRange({ range: "ytd" }, { advanced: true, today }).range).toMatchObject({ from: "2026-01-01", bucket: "month" });
    const custom = parseRange({ range: "custom", from: "2026-03-10", to: "2026-03-01" }, { advanced: true, today }).range;
    expect(custom).toMatchObject({ from: "2026-03-01", to: "2026-03-10", days: 10 });
    expect(parseRange({ range: "custom", from: "nope", to: "2026-03-01" }, { advanced: true, today }).range.preset).toBe("30d");
  });
});

describe("buckets", () => {
  it("lists weekly buckets starting on Monday", () => {
    expect(bucketKeys({ from: "2026-12-01", to: "2026-12-19", bucket: "week" })).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });

  it("zero-fills and sums series", () => {
    const points = seriesPoints(
      { from: "2026-12-17", to: "2026-12-19", bucket: "day" },
      {
        created: [{ at: "2026-12-17" }, { at: "2026-12-17" }, { at: "2026-12-30" }],
        value: [{ at: new Date(2026, 11, 19, 15).toISOString(), value: 250 }],
      },
    );
    expect(points).toEqual([
      { bucket: "2026-12-17", created: 2, value: 0 },
      { bucket: "2026-12-18", created: 0, value: 0 },
      { bucket: "2026-12-19", created: 0, value: 250 },
    ]);
  });
});

describe("helpers", () => {
  it("compares periods", () => {
    expect(percentChange(15, 10)).toBe(0.5);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(0, 0)).toBe(0);
  });

  it("checks calendar-day ranges", () => {
    expect(inRange("2026-12-19", { from: "2026-12-01", to: "2026-12-19" })).toBe(true);
    expect(inRange(new Date(2026, 11, 20, 0, 30).toISOString(), { from: "2026-12-01", to: "2026-12-19" })).toBe(false);
  });

  it("folds the tail into Other", () => {
    const rows = [1, 5, 3, 2].map((v, i) => ({ label: `r${i}`, value: v }));
    expect(topRows(rows, 3)).toEqual([{ label: "r1", value: 5 }, { label: "r2", value: 3 }, { label: "Other", value: 3 }]);
  });
});
