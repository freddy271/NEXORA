"use client";

import { Plus, Receipt, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { EmptyState } from "../../shared/components/empty-state";
import { OptionBadge } from "../../shared/components/option-badge";
import { OptionSelect } from "../../shared/components/option-select";
import { formatCurrency, formatDate } from "../../shared/format";
import { projectColorClass } from "../../shared/options";
import type { Lookups } from "../../shared/types";
import { cn } from "@/lib/utils";
import { deleteExpense } from "../actions";
import { EXPENSE_CATEGORY, PAYMENT_METHOD } from "../options";
import { localToday } from "../totals";
import type { Expense } from "../types";
import { ExpenseFormDialog } from "./expense-form-dialog";
import { RowMenu } from "./row-menu";
import { SummaryStrip } from "./summary-strip";

const PERIODS = [
  { value: "all", label: "All time" },
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "year", label: "This year" },
] as const;
type Period = (typeof PERIODS)[number]["value"];

function inPeriod(date: string, period: Period, today: string): boolean {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const month = today.slice(0, 7);
  const last = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  switch (period) {
    case "all":
      return true;
    case "month":
      return date.startsWith(month);
    case "last-month":
      return date.startsWith(last);
    case "year":
      return date.startsWith(String(y));
  }
}

export function ExpensesView({
  expenses,
  lookups,
  canEdit,
}: {
  expenses: Expense[];
  lookups: Lookups;
  canEdit: boolean;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("all");
  const [dialog, setDialog] = useState<{ open: boolean; item: Expense | null }>({ open: false, item: null });
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const today = localToday();

  const projects = useMemo(() => new Map(lookups.projects.map((p) => [p.id, p])), [lookups.projects]);
  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      expenses.filter(
        (e) =>
          (!category || e.category === category) &&
          inPeriod(e.spent_on, period, today) &&
          (!q || [e.description, e.vendor, e.notes].some((v) => v?.toLowerCase().includes(q))),
      ),
    [expenses, category, period, q, today],
  );

  const total = filtered.reduce((s, e) => s + e.amount, 0);
  const thisMonth = expenses.filter((e) => inPeriod(e.spent_on, "month", today)).reduce((s, e) => s + e.amount, 0);
  const lastMonth = expenses.filter((e) => inPeriod(e.spent_on, "last-month", today)).reduce((s, e) => s + e.amount, 0);
  const topCategory = useMemo(() => {
    const sums = new Map<string, number>();
    for (const e of expenses)
      if (inPeriod(e.spent_on, "year", today)) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
    const top = [...sums.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? { label: EXPENSE_CATEGORY.get(top[0] as Expense["category"]).label, amount: top[1] } : null;
  }, [expenses, today]);

  const newButton = canEdit ? (
    <Button onClick={() => setDialog({ open: true, item: null })}>
      <Plus /> Record expense
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      {expenses.length ? (
        <SummaryStrip
          items={[
            { label: "This month", value: formatCurrency(thisMonth) },
            { label: "Last month", value: formatCurrency(lastMonth) },
            {
              label: "Top category this year",
              value: topCategory ? formatCurrency(topCategory.amount) : "—",
              hint: topCategory?.label,
            },
            {
              label: "Shown below",
              value: formatCurrency(total),
              hint: `${filtered.length} ${filtered.length === 1 ? "expense" : "expenses"}`,
            },
          ]}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <OptionSelect
          className="w-36"
          value={period}
          options={PERIODS}
          onChange={(v) => setPeriod((v ?? "all") as Period)}
        />
        <OptionSelect
          className="w-52"
          nullable
          noneLabel="All categories"
          placeholder="All categories"
          value={category}
          options={EXPENSE_CATEGORY.options}
          onChange={setCategory}
        />
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-60 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses"
              aria-label="Search expenses"
              className="pl-8"
            />
          </div>
          {newButton}
        </div>
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses yet"
          description="Record what the business spends to see your real profit and where the money goes."
          action={newButton}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          compact
          title="No matching expenses"
          description="Try a different period, category or search."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden lg:table-cell">Project</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((e) => {
                const project = e.project_id ? projects.get(e.project_id) : undefined;
                return (
                  <TableRow
                    key={e.id}
                    className={cn(canEdit && "cursor-pointer")}
                    onClick={() => canEdit && setDialog({ open: true, item: e })}
                  >
                    <TableCell className="pl-4 whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDate(e.spent_on, "MMM d")}
                    </TableCell>
                    <TableCell className="max-w-72">
                      <p className="truncate font-medium">{e.description}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[e.vendor, e.payment_method && PAYMENT_METHOD.get(e.payment_method).label]
                          .filter(Boolean)
                          .join(" · ") || " "}
                      </p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <OptionBadge option={EXPENSE_CATEGORY.get(e.category)} />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {project ? (
                        <Link
                          href={`/projects/${project.id}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="inline-flex max-w-48 items-center gap-1.5 truncate text-sm hover:underline"
                        >
                          <span className={cn("size-2 shrink-0 rounded-full", projectColorClass(project.color))} />
                          <span className="truncate">{project.name}</span>
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatCurrency(e.amount)}</TableCell>
                    <TableCell className="pr-2">
                      {canEdit ? (
                        <RowMenu
                          label={e.description}
                          onEdit={() => setDialog({ open: true, item: e })}
                          onDelete={() => setDeleting(e)}
                        />
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <ExpenseFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((s) => ({ ...s, open }))}
        expense={dialog.item}
        lookups={lookups}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete expense?"
        description={
          <>
            <span className="font-medium text-foreground">{deleting?.description}</span> (
            {formatCurrency(deleting?.amount ?? 0)}) will be permanently deleted.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteExpense(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Expense deleted");
        }}
      />
    </div>
  );
}
