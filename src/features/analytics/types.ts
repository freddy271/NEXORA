import type { LucideIcon } from "lucide-react";

import type { Feature } from "@/lib/billing/plans";

import type { Bucket, DateRange } from "./range";
import type { ModuleContext } from "../shared/context";

export type ValueFormat = "number" | "currency" | "percent" | "days";

export interface Metric {
  id: string;
  label: string;
  value: number | null;
  /** Same metric over the previous period; omit for point-in-time numbers. */
  previous?: number | null;
  format: ValueFormat;
  /** Whether a rise is good news (colors the change). */
  better?: "up" | "down";
  hint?: string;
  href?: string;
}

export interface TimeSeriesChart {
  kind: "timeseries";
  id: string;
  title: string;
  description?: string;
  format: ValueFormat;
  mark: "bar" | "line";
  bucket: Bucket;
  /** Up to 4 series; colors follow this order. */
  series: { key: string; label: string }[];
  points: ({ bucket: string } & Record<string, number | string>)[];
}

export interface CategoryChart {
  kind: "category";
  id: string;
  title: string;
  description?: string;
  format: ValueFormat;
  rows: { label: string; value: number; href?: string }[];
  emptyText?: string;
}

export type Chart = TimeSeriesChart | CategoryChart;

export interface SectionData {
  metrics: Metric[];
  charts: Chart[];
  /** Set when a query hit its row cap, so numbers may be incomplete. */
  truncated?: boolean;
}

/**
 * A module's contribution to Analytics. To add one (finance, inventory,
 * team…), write a source in ./sources and add it to SOURCES in
 * ./sources/index.ts. `load` runs with the user's RLS-scoped client.
 */
export interface AnalyticsSource {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Plan feature the section needs; others see an upgrade prompt. */
  feature?: Feature;
  load: (ctx: ModuleContext, range: DateRange) => Promise<SectionData>;
}

export type Section =
  | { id: string; title: string; description: string; status: "ready"; data: SectionData }
  | { id: string; title: string; description: string; status: "locked"; feature: Feature }
  | { id: string; title: string; description: string; status: "error" };
