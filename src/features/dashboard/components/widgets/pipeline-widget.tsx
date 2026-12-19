"use client";

import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";

import { formatCurrency } from "../../../shared/format";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";
import { ChartTooltipBox, VIZ_VARS } from "./chart-tooltip";

export function PipelineWidget({ data }: { data: DashboardData["pipeline"] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const count = data.reduce((s, d) => s + d.count, 0);
  if (!count) {
    return (
      <WidgetEmpty
        action={
          <Link href="/crm?tab=pipeline" className="text-xs font-medium text-foreground hover:underline">
            Open pipeline
          </Link>
        }
      >
        No open deals. Add deals in the CRM to see your pipeline here.
      </WidgetEmpty>
    );
  }

  return (
    <div className={cn("flex h-full flex-col gap-2", VIZ_VARS)}>
      <p className="text-sm text-muted-foreground">
        <span className="text-xl font-semibold text-foreground tabular-nums">{formatCurrency(total)}</span> across {count}{" "}
        open {count === 1 ? "deal" : "deals"}
      </p>
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%" minHeight={160}>
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={6}>
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="name"
              tickLine={false}
              axisLine={false}
              width={92}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltipBox title={String(payload[0]!.payload.name)}>
                    {formatCurrency(Number(payload[0]!.value))} · {payload[0]!.payload.count}{" "}
                    {payload[0]!.payload.count === 1 ? "deal" : "deals"}
                  </ChartTooltipBox>
                ) : null
              }
            />
            <Bar
              dataKey="value"
              fill="var(--viz-series-1)"
              radius={[0, 4, 4, 0]}
              maxBarSize={22}
              animationDuration={400}
              label={{
                position: "right",
                fill: "var(--muted-foreground)",
                fontSize: 11,
                formatter: (v: unknown) => (Number(v) ? formatCurrency(Number(v), "USD", true) : ""),
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
