import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Headline number with an optional change versus a previous period.
 * `goodWhenUp` sets whether a rise reads as good (income) or bad (expenses).
 */
export function KpiCard({
  href,
  icon: Icon,
  label,
  value,
  change,
  goodWhenUp = true,
  hint,
  hintTone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  value: string;
  change?: number | null;
  goodWhenUp?: boolean;
  hint?: ReactNode;
  hintTone?: "warn";
}) {
  const up = (change ?? 0) >= 0;
  const good = up === goodWhenUp;
  return (
    <Link
      href={href}
      className="group flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        {change !== undefined && change !== null ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 font-medium tabular-nums",
              good ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
            )}
          >
            {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {Math.abs(change) >= 1000 ? ">999" : Math.abs(Math.round(change))}%
          </span>
        ) : null}
        {hint ? (
          <span className={cn(hintTone === "warn" && "font-medium text-red-600 dark:text-red-400")}>{hint}</span>
        ) : null}
      </span>
    </Link>
  );
}
