import { ArrowUpRight, CircleDollarSign, FileText, Landmark, Receipt, TrendingUp, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CashFlowChart } from "@/features/finance/components/cash-flow-chart";
import { CategoryBreakdown } from "@/features/finance/components/category-breakdown";
import { FinanceQuickActions } from "@/features/finance/components/finance-quick-actions";
import { KpiCard } from "@/features/finance/components/kpi-card";
import { DocumentStatusBadge } from "@/features/finance/components/status-badge";
import {
  getFinanceOverview,
  listDocuments,
  listExpenses,
  listOpenInvoices,
  listPayments,
} from "@/features/finance/queries";
import { balanceDue, isOverdue, localToday, percentChange } from "@/features/finance/totals";
import { EXPENSE_CATEGORY } from "@/features/finance/options";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { formatCurrency, formatDate } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Finances" };

export default async function FinanceOverviewPage() {
  const ctx = await getModuleContext();
  const [overview, billing, lookups, openInvoices, invoices, payments, expenses] = await Promise.all([
    getFinanceOverview(ctx, 12),
    getCurrentBilling(),
    getLookups(ctx),
    listOpenInvoices(ctx),
    listDocuments(ctx, "invoice", { limit: 200 }),
    listPayments(ctx, { limit: 8 }),
    listExpenses(ctx, { limit: 8 }),
  ]);
  const canUseInvoices = hasFeature(billing.plan, "invoices");
  const editable = canWrite(ctx.role);
  const today = localToday();
  const companies = new Map(lookups.companies.map((c) => [c.id, c.name]));

  const netThisMonth = overview.income_this_month - overview.expenses_this_month;
  const netLastMonth = overview.income_last_month - overview.expenses_last_month;
  const netYtd = overview.income_ytd - overview.expenses_ytd;
  const isEmpty = !payments.length && !expenses.length && !invoices.length;

  const unpaid = invoices
    .filter((d) => d.status === "sent" || d.status === "partial")
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    .slice(0, 6);

  const recent = [
    ...payments.map((p) => ({
      id: `p-${p.id}`,
      date: p.received_on,
      created: p.created_at,
      title: p.company_id ? (companies.get(p.company_id) ?? "Payment received") : "Payment received",
      detail: "Payment",
      amount: p.amount,
      href: p.invoice_id ? `/finance/invoices/${p.invoice_id}` : "/finance/payments",
    })),
    ...expenses.map((e) => ({
      id: `e-${e.id}`,
      date: e.spent_on,
      created: e.created_at,
      title: e.description,
      detail: EXPENSE_CATEGORY.get(e.category).label,
      amount: -e.amount,
      href: "/finance/expenses",
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created))
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          This month so far, compared with last month. Income counts payments received; profit is income minus expenses.
        </p>
        {editable ? (
          <FinanceQuickActions lookups={lookups} openInvoices={openInvoices} canUseInvoices={canUseInvoices} />
        ) : null}
      </div>

      {isEmpty ? (
        <section className="rounded-xl border bg-card">
          <div className="mx-auto flex max-w-xl flex-col items-center px-6 py-12 text-center">
            <span className="mb-4 inline-flex size-11 items-center justify-center rounded-xl border bg-background">
              <Wallet className="size-5 text-primary" />
            </span>
            <h2 className="text-base font-semibold tracking-tight">Start tracking your money</h2>
            <p className="mt-1.5 text-sm text-pretty text-muted-foreground">
              Record what comes in and what goes out, and Nexora will show your profit, cash flow and who still owes
              you.
              {canUseInvoices ? " Invoices you send to CRM clients update automatically as they are paid." : ""}
            </p>
            {editable ? (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {canUseInvoices ? (
                  <Button asChild>
                    <Link href="/finance/invoices/new">
                      <FileText /> Create an invoice
                    </Link>
                  </Button>
                ) : null}
                <Button variant={canUseInvoices ? "outline" : "default"} asChild>
                  <Link href="/finance/expenses">
                    <Receipt /> Record expenses
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/finance/payments">
                    <CircleDollarSign /> Record payments
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              href="/finance/payments"
              icon={TrendingUp}
              label="Income this month"
              value={formatCurrency(overview.income_this_month)}
              change={percentChange(overview.income_this_month, overview.income_last_month)}
              hint={`${formatCurrency(overview.income_last_month)} last month`}
            />
            <KpiCard
              href="/finance/expenses"
              icon={Receipt}
              label="Expenses this month"
              value={formatCurrency(overview.expenses_this_month)}
              change={percentChange(overview.expenses_this_month, overview.expenses_last_month)}
              goodWhenUp={false}
              hint={`${formatCurrency(overview.expenses_last_month)} last month`}
            />
            <KpiCard
              href="/finance"
              icon={Landmark}
              label="Profit this month"
              value={formatCurrency(netThisMonth)}
              change={percentChange(netThisMonth, netLastMonth)}
              hint={`${formatCurrency(netYtd)} this year`}
            />
            <KpiCard
              href={canUseInvoices ? "/finance/invoices" : "/settings/billing"}
              icon={FileText}
              label="Owed to you"
              value={formatCurrency(overview.outstanding_total)}
              hint={
                overview.overdue_count
                  ? `${formatCurrency(overview.overdue_total)} overdue on ${overview.overdue_count} ${overview.overdue_count === 1 ? "invoice" : "invoices"}`
                  : overview.outstanding_count
                    ? `${overview.outstanding_count} unpaid, none overdue`
                    : canUseInvoices
                      ? "No unpaid invoices"
                      : "Invoices are on Pro and above"
              }
              hintTone={overview.overdue_count ? "warn" : undefined}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Panel title="Cash flow" subtitle="Last 12 months" className="lg:col-span-2">
              <CashFlowChart data={overview.monthly} />
            </Panel>
            <Panel
              title="Spending by category"
              subtitle={`${formatCurrency(overview.expenses_ytd)} this year`}
              href="/finance/expenses"
            >
              {overview.expenses_by_category_ytd.length ? (
                <CategoryBreakdown data={overview.expenses_by_category_ytd} />
              ) : (
                <PanelEmpty>No expenses recorded this year.</PanelEmpty>
              )}
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Unpaid invoices"
              subtitle={overview.outstanding_count ? `${overview.outstanding_count} open` : undefined}
              href="/finance/invoices"
            >
              {!canUseInvoices && !invoices.length ? (
                <PanelEmpty>
                  Invoices and estimates are available on Pro and above.{" "}
                  <Link href="/settings/billing" className="font-medium text-foreground hover:underline">
                    See plans
                  </Link>
                </PanelEmpty>
              ) : unpaid.length ? (
                <ul className="-mx-2 flex flex-col">
                  {unpaid.map((d) => (
                    <li key={d.id}>
                      <Link
                        href={`/finance/invoices/${d.id}`}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            <span className="tabular-nums">{d.number}</span>
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {d.company_id ? (companies.get(d.company_id) ?? "No client") : "No client"}
                            </span>
                          </p>
                          <p
                            className={cn(
                              "text-xs",
                              isOverdue(d, today) ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
                            )}
                          >
                            {d.due_date ? `Due ${formatDate(d.due_date)}` : "No due date"}
                          </p>
                        </div>
                        <span className="hidden sm:inline-flex">
                          <DocumentStatusBadge doc={d} today={today} />
                        </span>
                        <span className="w-24 text-right text-sm font-medium tabular-nums">
                          {formatCurrency(balanceDue(d))}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <PanelEmpty>
                  {invoices.length ? "Nothing outstanding. Every sent invoice is paid." : "No invoices yet."}
                </PanelEmpty>
              )}
            </Panel>
            <Panel title="Recent transactions" subtitle="Payments and expenses">
              {recent.length ? (
                <ul className="-mx-2 flex flex-col">
                  {recent.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={t.href}
                        className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/50"
                      >
                        <span
                          className={cn(
                            "flex size-7 shrink-0 items-center justify-center rounded-md border",
                            t.amount > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground",
                          )}
                        >
                          {t.amount > 0 ? <CircleDollarSign className="size-3.5" /> : <Receipt className="size-3.5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{t.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.detail} · {formatDate(t.date, "MMM d")}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "text-sm font-medium tabular-nums",
                            t.amount > 0 && "text-emerald-700 dark:text-emerald-400",
                          )}
                        >
                          {t.amount > 0 ? "+" : "−"}
                          {formatCurrency(Math.abs(t.amount))}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <PanelEmpty>No payments or expenses recorded yet.</PanelEmpty>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  href,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-xl border bg-card", className)}>
      <div className="flex h-12 items-center gap-2 border-b px-4">
        <h2 className="text-sm font-medium">{title}</h2>
        {subtitle ? <span className="text-xs text-muted-foreground">{subtitle}</span> : null}
        {href ? (
          <Link
            href={href}
            className="ml-auto inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            View all <ArrowUpRight className="size-3" />
          </Link>
        ) : null}
      </div>
      <div className="flex-1 p-4">{children}</div>
    </section>
  );
}

function PanelEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex h-full min-h-32 items-center justify-center text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
