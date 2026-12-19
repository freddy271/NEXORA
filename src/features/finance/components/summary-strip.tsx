import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Compact row of totals above a finance list. */
export function SummaryStrip({
  items,
}: {
  items: { label: string; value: ReactNode; hint?: ReactNode; tone?: "warn" }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p
            className={cn(
              "mt-1 text-lg font-semibold tracking-tight tabular-nums",
              item.tone === "warn" && "text-red-600 dark:text-red-400",
            )}
          >
            {item.value}
          </p>
          {item.hint ? <p className="text-xs text-muted-foreground">{item.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}
