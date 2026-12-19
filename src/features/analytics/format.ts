import { formatCurrency, formatNumber } from "../shared/format";
import type { ValueFormat } from "./types";

export function formatValue(value: number | null | undefined, format: ValueFormat, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  switch (format) {
    case "currency":
      return formatCurrency(value, "USD", compact || Math.abs(value) >= 100_000);
    case "percent":
      return `${Math.round(value * 100)}%`;
    case "days":
      return value < 1 && value > 0 ? "< 1 day" : `${value.toFixed(value < 10 ? 1 : 0).replace(/\.0$/, "")} ${value === 1 ? "day" : "days"}`;
    default:
      return compact && Math.abs(value) >= 10_000
        ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value)
        : formatNumber(value);
  }
}

/** Short axis tick text. */
export function formatTick(value: number, format: ValueFormat): string {
  if (format === "currency")
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(value);
  if (format === "percent") return `${Math.round(value * 100)}%`;
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
