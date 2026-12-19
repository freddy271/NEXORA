import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns";

/**
 * Date ranges for analytics. Dates are calendar days ("yyyy-MM-dd"), both
 * ends inclusive, in the server's time zone (the same as the dashboard).
 */

export const RANGE_PRESETS = [
  { value: "7d", label: "Last 7 days", advanced: false },
  { value: "30d", label: "Last 30 days", advanced: false },
  { value: "90d", label: "Last 90 days", advanced: false },
  { value: "12m", label: "Last 12 months", advanced: true },
  { value: "ytd", label: "Year to date", advanced: true },
  { value: "custom", label: "Custom range", advanced: true },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]["value"];

/** Ranges longer than this need the advancedAnalytics feature. */
export const BASIC_MAX_DAYS = 90;
/** Hard cap for any range, to keep queries bounded. */
export const MAX_RANGE_DAYS = 3 * 366;

export type Bucket = "day" | "week" | "month";

export interface DateRange {
  preset: RangePreset;
  from: string;
  to: string;
  days: number;
  bucket: Bucket;
  /** The same number of days immediately before `from`. */
  previous: { from: string; to: string };
}

const DAY = "yyyy-MM-dd";

function parseDay(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

export function bucketFor(days: number): Bucket {
  if (days <= 31) return "day";
  if (days <= 190) return "week";
  return "month";
}

function build(preset: RangePreset, from: Date, to: Date): DateRange {
  const days = differenceInCalendarDays(to, from) + 1;
  const prevTo = subDays(from, 1);
  return {
    preset,
    from: format(from, DAY),
    to: format(to, DAY),
    days,
    bucket: bucketFor(days),
    previous: { from: format(subDays(prevTo, days - 1), DAY), to: format(prevTo, DAY) },
  };
}

export type ParsedRange = { range: DateRange; downgraded: boolean };

/**
 * Turn search params into a range. Without `advanced`, only the basic presets
 * are allowed; anything else falls back to the last 30 days and is flagged so
 * the page can say why.
 */
export function parseRange(
  params: { range?: string; from?: string; to?: string },
  { advanced, today = new Date() }: { advanced: boolean; today?: Date },
): ParsedRange {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const preset = RANGE_PRESETS.find((p) => p.value === params.range)?.value ?? "30d";
  const def = RANGE_PRESETS.find((p) => p.value === preset)!;
  if (def.advanced && !advanced) return { range: build("30d", subDays(end, 29), end), downgraded: true };

  switch (preset) {
    case "7d":
      return { range: build(preset, subDays(end, 6), end), downgraded: false };
    case "90d":
      return { range: build(preset, subDays(end, 89), end), downgraded: false };
    case "12m":
      return { range: build(preset, addDays(subMonths(end, 12), 1), end), downgraded: false };
    case "ytd":
      return { range: build(preset, startOfYear(end), end), downgraded: false };
    case "custom": {
      let from = parseDay(params.from);
      let to = parseDay(params.to);
      if (!from || !to) return { range: build("30d", subDays(end, 29), end), downgraded: false };
      if (from > to) [from, to] = [to, from];
      if (differenceInCalendarDays(to, from) + 1 > MAX_RANGE_DAYS) from = subDays(to, MAX_RANGE_DAYS - 1);
      return { range: build(preset, from, to), downgraded: false };
    }
    default:
      return { range: build("30d", subDays(end, 29), end), downgraded: false };
  }
}

/** Start of the bucket containing `date`. Weeks start on Monday. */
export function bucketStart(date: Date, bucket: Bucket): Date {
  if (bucket === "week") return startOfWeek(date, { weekStartsOn: 1 });
  if (bucket === "month") return startOfMonth(date);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function bucketKey(date: Date, bucket: Bucket): string {
  return format(bucketStart(date, bucket), DAY);
}

/** Every bucket key in the range, in order. */
export function bucketKeys(range: Pick<DateRange, "from" | "to" | "bucket">): string[] {
  const end = parseISO(range.to);
  const step = range.bucket === "day" ? addDays : range.bucket === "week" ? addWeeks : addMonths;
  const keys: string[] = [];
  for (let d = bucketStart(parseISO(range.from), range.bucket); d <= end; d = step(d, 1)) keys.push(format(d, DAY));
  return keys;
}

/** ISO timestamps bounding [from 00:00, to + 1 day 00:00) for timestamptz filters. */
export function timestampBounds(from: string, to: string): { gte: string; lt: string } {
  return { gte: parseISO(from).toISOString(), lt: addDays(parseISO(to), 1).toISOString() };
}

export function bucketLabel(key: string, bucket: Bucket, long = false): string {
  const d = parseISO(key);
  if (bucket === "month") return format(d, long ? "MMMM yyyy" : "MMM yy");
  if (bucket === "week") return long ? `Week of ${format(d, "MMM d, yyyy")}` : format(d, "MMM d");
  return format(d, long ? "EEEE, MMM d" : "MMM d");
}

export function describeRange(range: DateRange): string {
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${format(parseISO(range.from), sameYear ? "MMM d" : "MMM d, yyyy")} – ${format(parseISO(range.to), "MMM d, yyyy")}`;
}
