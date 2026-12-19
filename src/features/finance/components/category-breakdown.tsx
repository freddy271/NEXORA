import { formatCurrency } from "../../shared/format";
import { EXPENSE_CATEGORY } from "../options";
import type { FinanceOverview } from "../types";

/** Ranked bar list: one hue, magnitude only, value and share labelled. */
export function CategoryBreakdown({
  data,
  limit = 6,
}: {
  data: FinanceOverview["expenses_by_category_ytd"];
  limit?: number;
}) {
  const total = data.reduce((s, c) => s + c.amount, 0);
  const top = data.slice(0, limit);
  const rest = data.slice(limit).reduce((s, c) => s + c.amount, 0);
  const rows =
    rest > 0
      ? [
          ...top.map((c) => ({ label: EXPENSE_CATEGORY.get(c.category)?.label ?? c.category, amount: c.amount })),
          { label: "Everything else", amount: rest },
        ]
      : top.map((c) => ({ label: EXPENSE_CATEGORY.get(c.category)?.label ?? c.category, amount: c.amount }));
  const max = Math.max(...rows.map((r) => r.amount), 1);

  return (
    <ul className="flex flex-col gap-3 [--viz-bar:#257de0] dark:[--viz-bar:#338ced]">
      {rows.map((r) => (
        <li key={r.label} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              {formatCurrency(r.amount)}
              <span className="ml-1.5 text-xs text-muted-foreground">
                {total ? Math.round((r.amount / total) * 100) : 0}%
              </span>
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-(--viz-bar)"
              style={{ width: `${Math.max((r.amount / max) * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
