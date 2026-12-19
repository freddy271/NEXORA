"use client";

import { FileText, Landmark, Receipt, TrendingUp } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { CashFlowChart } from "../../../finance/components/cash-flow-chart";
import { DocumentStatusBadge } from "../../../finance/components/status-badge";
import { balanceDue, isOverdue, localToday } from "../../../finance/totals";
import { formatCurrency, formatDate } from "../../../shared/format";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";

const unavailable = <WidgetEmpty>Finance data could not be loaded. Try again in a moment.</WidgetEmpty>;

function Figure({
  href,
  icon: Icon,
  label,
  value,
  hint,
  warn,
}: {
  href: string;
  icon: typeof TrendingUp;
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-2 rounded-lg p-3 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className={cn("text-xs text-muted-foreground", warn && "font-medium text-red-600 dark:text-red-400")}>
        {hint}
      </span>
    </Link>
  );
}

export function FinanceSummaryWidget({ data, compact }: { data: DashboardData["finance"]; compact: boolean }) {
  const o = data.overview;
  if (!o) return unavailable;
  const profit = o.income_this_month - o.expenses_this_month;
  const compactValue = (v: number) => formatCurrency(v, "USD", Math.abs(v) >= 100_000);
  return (
    <div className={cn("grid gap-1", compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
      <Figure
        href="/finance/payments"
        icon={TrendingUp}
        label="Income this month"
        value={compactValue(o.income_this_month)}
        hint={`${formatCurrency(o.income_last_month)} last month`}
      />
      <Figure
        href="/finance/expenses"
        icon={Receipt}
        label="Expenses this month"
        value={compactValue(o.expenses_this_month)}
        hint={`${formatCurrency(o.expenses_last_month)} last month`}
      />
      <Figure
        href="/finance"
        icon={Landmark}
        label="Profit this month"
        value={compactValue(profit)}
        hint={`${formatCurrency(o.income_ytd - o.expenses_ytd)} this year`}
      />
      <Figure
        href="/finance/invoices"
        icon={FileText}
        label="Owed to you"
        value={compactValue(o.outstanding_total)}
        hint={
          o.overdue_count
            ? `${formatCurrency(o.overdue_total)} overdue`
            : `${o.outstanding_count} unpaid ${o.outstanding_count === 1 ? "invoice" : "invoices"}`
        }
        warn={o.overdue_count > 0}
      />
    </div>
  );
}

export function CashFlowWidget({ data }: { data: DashboardData["finance"] }) {
  const o = data.overview;
  if (!o) return unavailable;
  if (!o.monthly.some((m) => m.income || m.expenses)) {
    return (
      <WidgetEmpty
        action={
          <Link href="/finance" className="text-xs font-medium text-foreground hover:underline">
            Open finances
          </Link>
        }
      >
        Record payments and expenses to see your cash flow.
      </WidgetEmpty>
    );
  }
  return <CashFlowChart data={o.monthly} height={180} compact />;
}

export function UnpaidInvoicesWidget({ data }: { data: DashboardData["finance"] }) {
  if (!data.overview) return unavailable;
  if (!data.unpaidInvoices.length) {
    return (
      <WidgetEmpty
        action={
          <Link href="/finance/invoices" className="text-xs font-medium text-foreground hover:underline">
            Go to invoices
          </Link>
        }
      >
        No unpaid invoices. Everything you have sent is paid.
      </WidgetEmpty>
    );
  }
  const today = localToday();
  return (
    <ul className="-mx-2 flex flex-col">
      {data.unpaidInvoices.map((d) => (
        <li key={d.id}>
          <Link
            href={`/finance/invoices/${d.id}`}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/50"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                <span className="font-medium tabular-nums">{d.number}</span>
                {d.company ? <span className="text-muted-foreground"> · {d.company}</span> : null}
              </p>
              <p
                className={cn(
                  "text-xs",
                  isOverdue(d, today) ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
                )}
              >
                {d.due_date ? `Due ${formatDate(d.due_date, "MMM d")}` : "No due date"}
              </p>
            </div>
            <DocumentStatusBadge doc={d} today={today} />
            <span className="text-sm font-medium tabular-nums">{formatCurrency(balanceDue(d))}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
