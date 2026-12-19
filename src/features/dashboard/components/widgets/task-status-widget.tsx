import Link from "next/link";

import { cn } from "@/lib/utils";

import { TASK_STATUS, TONE_DOT } from "../../../shared/options";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";

export function TaskStatusWidget({ data }: { data: DashboardData["tasksByStatus"] }) {
  const total = data.reduce((s, d) => s + d.count, 0);
  if (!total) return <WidgetEmpty>No tasks yet. Status breakdown appears once work is tracked.</WidgetEmpty>;
  const visible = data.filter((d) => d.count > 0);

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Segmented bar: one segment per status, 2px surface gaps between fills. */}
      <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Tasks by status">
        {visible.map((d) => (
          <div
            key={d.status}
            className={cn("h-full first:rounded-l-full last:rounded-r-full", TONE_DOT[TASK_STATUS.get(d.status).tone])}
            style={{ width: `${(d.count / total) * 100}%` }}
            title={`${TASK_STATUS.get(d.status).label}: ${d.count}`}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {data.map((d) => {
          const option = TASK_STATUS.get(d.status);
          return (
            <li key={d.status}>
              <Link href="/tasks" className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-muted/40">
                <span className={cn("size-2 rounded-full", TONE_DOT[option.tone])} />
                <span className="flex-1 text-muted-foreground">{option.label}</span>
                <span className="font-medium tabular-nums">{d.count}</span>
                <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                  {Math.round((d.count / total) * 100)}%
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
