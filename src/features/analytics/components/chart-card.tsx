"use client";

import { BarChart3, Table2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { bucketLabel } from "../range";
import { formatTick, formatValue } from "../format";
import type { CategoryChart, Chart, TimeSeriesChart } from "../types";

/** Categorical slots 1-4 (validated palette), stepped for each theme. */
const VIZ_VARS =
  "[--viz-1:#257de0] [--viz-2:#f47230] [--viz-3:#00b894] [--viz-4:#f2a600] dark:[--viz-1:#338ced] dark:[--viz-2:#e76624] dark:[--viz-3:#00a888] dark:[--viz-4:#d28e05]";
const SERIES_COLOR = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)"];

export function ChartCard({ chart, className }: { chart: Chart; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cn("flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4", VIZ_VARS, className)} aria-label={chart.title}>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium">{chart.title}</h3>
          {chart.description ? <p className="text-xs text-muted-foreground">{chart.description}</p> : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground"
          aria-label={asTable ? "Show as chart" : "Show as table"}
          title={asTable ? "Show as chart" : "Show as table"}
          onClick={() => setAsTable((v) => !v)}
        >
          {asTable ? <BarChart3 /> : <Table2 />}
        </Button>
      </header>
      {chart.kind === "timeseries" ? (
        asTable ? <SeriesTable chart={chart} /> : <SeriesChart chart={chart} />
      ) : (
        <CategoryBars chart={chart} asTable={asTable} />
      )}
    </section>
  );
}

function SeriesChart({ chart }: { chart: TimeSeriesChart }) {
  const total = chart.points.reduce((s, p) => s + chart.series.reduce((a, se) => a + Number(p[se.key] ?? 0), 0), 0);
  if (!total) return <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">No activity in this period.</p>;

  const Chart = chart.mark === "line" ? LineChart : BarChart;
  return (
    <div className="flex flex-col gap-2">
      {chart.series.length > 1 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {chart.series.map((s, i) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: SERIES_COLOR[i] }} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={chart.points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%" barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="bucket"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(k: string) => bucketLabel(k, chart.bucket)}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              allowDecimals={chart.format !== "number"}
              tickLine={false}
              axisLine={false}
              width={chart.format === "currency" ? 56 : 36}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(v: number) => formatTick(v, chart.format)}
            />
            <Tooltip
              cursor={chart.mark === "line" ? { stroke: "var(--border)" } : { fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="mb-1 font-medium">{bucketLabel(String(label), chart.bucket, true)}</p>
                    {chart.series.map((s, i) => (
                      <p key={s.key} className="flex items-center gap-2 text-muted-foreground">
                        <span className="size-2 rounded-sm" style={{ background: SERIES_COLOR[i] }} aria-hidden />
                        <span className="flex-1">{s.label}</span>
                        <span className="font-medium text-foreground tabular-nums">
                          {formatValue(Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0), chart.format)}
                        </span>
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {chart.series.map((s, i) =>
              chart.mark === "line" ? (
                <Line key={s.key} dataKey={s.key} name={s.label} stroke={SERIES_COLOR[i]} strokeWidth={2} dot={false} animationDuration={400} />
              ) : (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES_COLOR[i]} radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={400} />
              ),
            )}
          </Chart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function SeriesTable({ chart }: { chart: TimeSeriesChart }) {
  return (
    <div className="max-h-64 overflow-auto rounded-lg border">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-muted/80 backdrop-blur">
          <tr>
            <th className="px-3 py-1.5 text-left font-medium">{chart.bucket === "day" ? "Day" : chart.bucket === "week" ? "Week of" : "Month"}</th>
            {chart.series.map((s) => (
              <th key={s.key} className="px-3 py-1.5 text-right font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {chart.points.map((p) => (
            <tr key={p.bucket}>
              <td className="px-3 py-1.5 text-muted-foreground">{bucketLabel(p.bucket, chart.bucket, chart.bucket === "month")}</td>
              {chart.series.map((s) => (
                <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">
                  {formatValue(Number(p[s.key] ?? 0), chart.format)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CategoryBars({ chart, asTable }: { chart: CategoryChart; asTable: boolean }) {
  const max = Math.max(0, ...chart.rows.map((r) => r.value));
  if (!chart.rows.length || max === 0)
    return <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">{chart.emptyText ?? "No data yet."}</p>;
  // Percent bars are measured against 100%, everything else against the largest row.
  const scale = chart.format === "percent" ? 1 : max;

  if (asTable)
    return (
      <div className="overflow-auto rounded-lg border">
        <table className="w-full text-xs">
          <tbody className="divide-y">
            {chart.rows.map((r) => (
              <tr key={r.label}>
                <td className="px-3 py-1.5">{r.label}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{formatValue(r.value, chart.format)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <ul className="flex flex-col gap-2.5">
      {chart.rows.map((r) => {
        const label = r.href ? (
          <Link href={r.href} className="truncate hover:underline">
            {r.label}
          </Link>
        ) : (
          <span className="truncate">{r.label}</span>
        );
        return (
          <li key={r.label} className="grid gap-1">
            <div className="flex items-baseline gap-2 text-xs">
              <span className="flex min-w-0 flex-1">{label}</span>
              <span className="font-medium tabular-nums">{formatValue(r.value, chart.format)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-(--viz-1) transition-[width] duration-500"
                style={{ width: `${r.value > 0 ? Math.max(2, (r.value / scale) * 100) : 0}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
