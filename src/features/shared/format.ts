import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from "date-fns";

/** Parse a `date` column (YYYY-MM-DD) as a local calendar date. */
export function parseDateOnly(value: string): Date {
  return parseISO(value);
}

export function formatDate(value: string | null | undefined, pattern = "MMM d, yyyy"): string {
  if (!value) return "—";
  return format(parseISO(value), pattern);
}

export function formatRelative(value: string): string {
  return formatDistanceToNowStrict(parseISO(value), { addSuffix: true });
}

/** Days from today until a date column; negative when in the past. */
export function daysUntil(value: string, today = new Date()): number {
  return differenceInCalendarDays(parseDateOnly(value), today);
}

export function describeDue(value: string | null): { label: string; overdue: boolean; soon: boolean } | null {
  if (!value) return null;
  const d = daysUntil(value);
  if (d < 0) return { label: d === -1 ? "Yesterday" : `${-d} days overdue`, overdue: true, soon: false };
  if (d === 0) return { label: "Today", overdue: false, soon: true };
  if (d === 1) return { label: "Tomorrow", overdue: false, soon: true };
  if (d < 7) return { label: format(parseDateOnly(value), "EEEE"), overdue: false, soon: d <= 3 };
  return { label: format(parseDateOnly(value), "MMM d"), overdue: false, soon: false };
}

export function formatCurrency(value: number, currency = "USD", compact = false): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function fullName(first: string, last: string | null | undefined): string {
  return [first, last].filter(Boolean).join(" ");
}
