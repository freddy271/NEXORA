import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { percentChange } from "../aggregate";
import { formatValue } from "../format";
import type { Metric } from "../types";

function Change({ metric }: { metric: Metric }) {
  if (metric.previous === undefined) return null;
  const change =
    metric.format === "percent" && metric.value !== null && metric.previous !== null
      ? metric.value - metric.previous // percentage points
      : percentChange(metric.value, metric.previous);
  if (change === null) return metric.value === null ? null : <span>Nothing to compare with in the previous period</span>;

  const flat = Math.abs(change) < 0.005;
  const good = flat || !metric.better ? null : (change > 0) === (metric.better === "up");
  const Icon = flat ? ArrowRight : change > 0 ? ArrowUpRight : ArrowDownRight;
  const text = metric.format === "percent" ? `${Math.abs(Math.round(change * 100))} pts` : `${Math.abs(Math.round(change * 100))}%`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-medium",
        good === true && "text-emerald-700 dark:text-emerald-400",
        good === false && "text-red-700 dark:text-red-400",
        good === null && "text-muted-foreground",
      )}
      title={`Previous period: ${formatValue(metric.previous, metric.format)}`}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">{change > 0 ? "Up" : change < 0 ? "Down" : "No change"}</span>
      {flat ? "No change" : text}
      <span className="ml-1 font-normal text-muted-foreground">vs. previous period</span>
    </span>
  );
}

export function MetricTile({ metric }: { metric: Metric }) {
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{metric.label}</span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatValue(metric.value, metric.format)}</span>
      <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        {metric.previous !== undefined ? <Change metric={metric} /> : metric.hint ? <span>{metric.hint}</span> : null}
      </span>
      {metric.previous !== undefined && metric.hint ? <span className="text-xs text-muted-foreground/80">{metric.hint}</span> : null}
    </>
  );
  const className = "flex flex-col gap-1.5 rounded-xl border bg-card px-4 py-3";
  return metric.href ? (
    <Link
      href={metric.href}
      className={cn(className, "transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
