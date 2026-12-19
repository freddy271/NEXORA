"use client";

import { format, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";

import { formatCurrency } from "../../shared/format";
import type { FinanceOverview } from "../types";

/** Validated categorical slots 1 (blue) and 2 (orange), stepped per theme. */
export const CASH_FLOW_VARS =
  "[--viz-income:#257de0] [--viz-expense:#f47230] dark:[--viz-income:#338ced] dark:[--viz-expense:#e76624]";

export function CashFlowChart({
  data,
  height = 240,
  compact = false,
}: {
  data: FinanceOverview["monthly"];
  height?: number;
  compact?: boolean;
}) {
  const rows = data.map((m) => ({ ...m, label: format(parseISO(m.month), compact ? "MMM" : "MMM yy") }));
  return (
    <div className={cn("flex h-full flex-col gap-3", CASH_FLOW_VARS)}>
      <ul className="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-(--viz-income)" /> Income
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-(--viz-expense)" /> Expenses
        </li>
      </ul>
      <div className="min-h-0 flex-1" style={{ minHeight: height }}>
        <ResponsiveContainer width="100%" height="100%" minHeight={height}>
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              interval="preserveStartEnd"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={52}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              tickFormatter={(v: number) => formatCurrency(v, "USD", true)}
            />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]!.payload as (typeof rows)[number];
                const net = row.income - row.expenses;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                    <p className="mb-1 font-medium">{format(parseISO(row.month), "MMMM yyyy")}</p>
                    <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5">
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2 rounded-sm bg-(--viz-income)" /> Income
                      </dt>
                      <dd className="text-right tabular-nums">{formatCurrency(row.income)}</dd>
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="size-2 rounded-sm bg-(--viz-expense)" /> Expenses
                      </dt>
                      <dd className="text-right tabular-nums">{formatCurrency(row.expenses)}</dd>
                      <dt className="text-muted-foreground">Net</dt>
                      <dd className="text-right font-medium tabular-nums">{formatCurrency(net)}</dd>
                    </dl>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="income"
              name="Income"
              fill="var(--viz-income)"
              radius={[4, 4, 0, 0]}
              maxBarSize={20}
              animationDuration={400}
            />
            <Bar
              dataKey="expenses"
              name="Expenses"
              fill="var(--viz-expense)"
              radius={[4, 4, 0, 0]}
              maxBarSize={20}
              animationDuration={400}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Income and expenses by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Income</th>
            <th>Expenses</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <td>{format(parseISO(r.month), "MMMM yyyy")}</td>
              <td>{formatCurrency(r.income)}</td>
              <td>{formatCurrency(r.expenses)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
