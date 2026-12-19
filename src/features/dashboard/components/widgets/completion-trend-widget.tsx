"use client";

import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";

import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";
import { ChartTooltipBox, VIZ_VARS } from "./chart-tooltip";

export function CompletionTrendWidget({ data }: { data: DashboardData["completionTrend"] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!total) return <WidgetEmpty>No tasks completed in the last 14 days.</WidgetEmpty>;

  return (
    <div className={cn("flex h-full flex-col gap-2", VIZ_VARS)}>
      <p className="text-sm text-muted-foreground">
        <span className="text-xl font-semibold text-foreground tabular-nums">{total}</span> completed in 14 days
      </p>
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%" minHeight={160}>
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: -24 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(d: string) => format(parseISO(d), "MMM d")}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              width={48}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <ChartTooltipBox title={format(parseISO(String(payload[0]!.payload.date)), "EEEE, MMM d")}>
                    {String(payload[0]!.value)} completed
                  </ChartTooltipBox>
                ) : null
              }
            />
            <Bar dataKey="count" fill="var(--viz-series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
