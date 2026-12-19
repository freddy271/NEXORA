import { parseISO } from "date-fns";

import { bucketKey, bucketKeys, type DateRange } from "./range";

/** Series points with every bucket present (zero-filled). */
export function seriesPoints<K extends string>(
  range: Pick<DateRange, "from" | "to" | "bucket">,
  series: Record<K, { at: string | null | undefined; value?: number }[]>,
): ({ bucket: string } & Record<K, number>)[] {
  const keys = bucketKeys(range);
  const index = new Map(keys.map((k, i) => [k, i]));
  const points = keys.map((bucket) => {
    const p = { bucket } as { bucket: string } & Record<K, number>;
    for (const name of Object.keys(series) as K[]) (p as Record<K, number>)[name] = 0;
    return p;
  });
  for (const name of Object.keys(series) as K[]) {
    for (const item of series[name]) {
      if (!item.at) continue;
      const i = index.get(bucketKey(new Date(item.at.length === 10 ? parseISO(item.at) : item.at), range.bucket));
      if (i === undefined) continue;
      (points[i] as Record<K, number>)[name] += item.value ?? 1;
    }
  }
  return points;
}

/** True when an ISO timestamp or date falls inside [from, to] (calendar days). */
export function inRange(at: string | null | undefined, range: { from: string; to: string }): boolean {
  if (!at) return false;
  const day = at.length === 10 ? at : toLocalDay(at);
  return day >= range.from && day <= range.to;
}

export function toLocalDay(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function average(values: number[]): number | null {
  return values.length ? sum(values) / values.length : null;
}

export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

/** Relative change, or null when there's no meaningful base. */
export function percentChange(current: number | null, previous: number | null | undefined): number | null {
  if (current === null || previous === null || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / Math.abs(previous);
}

/** Top `limit` rows by value, the rest folded into "Other". */
export function topRows<T extends { label: string; value: number }>(rows: T[], limit: number): (T | { label: string; value: number })[] {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  if (sorted.length <= limit) return sorted;
  const rest = sum(sorted.slice(limit - 1).map((r) => r.value));
  return [...sorted.slice(0, limit - 1), { label: "Other", value: rest }];
}
