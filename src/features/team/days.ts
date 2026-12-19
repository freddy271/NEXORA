import { addDays, format, isWeekend, parseISO } from "date-fns";

import { ALLOWANCE_TYPES } from "./options";
import type { TimeOffRequest } from "./types";

/** Weekdays (Mon–Fri) between two `date` values, inclusive. Public holidays aren't known, so they count. */
export function countWorkdays(start: string, end: string): number {
  const s = parseISO(start);
  const e = parseISO(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
  let n = 0;
  for (let d = s; d <= e && n <= 400; d = addDays(d, 1)) if (!isWeekend(d)) n += 1;
  return n;
}

export function todayIso(now = new Date()): string {
  return format(now, "yyyy-MM-dd");
}

/** Approved requests that cover `date`. */
export function outOn<T extends Pick<TimeOffRequest, "start_date" | "end_date" | "status">>(requests: T[], date: string): T[] {
  return requests.filter((r) => r.status === "approved" && r.start_date <= date && r.end_date >= date);
}

/** Days used from the allowance in a calendar year (approved, allowance-type requests that start that year). */
export function allowanceUsed(requests: Pick<TimeOffRequest, "type" | "status" | "start_date" | "days">[], year: number): number {
  const prefix = `${year}-`;
  return requests
    .filter((r) => r.status === "approved" && ALLOWANCE_TYPES.includes(r.type) && r.start_date.startsWith(prefix))
    .reduce((sum, r) => sum + r.days, 0);
}
