"use client";

import type { ReactNode } from "react";

/** Tooltip body styled with the app's surface and text tokens. */
export function ChartTooltipBox({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-0.5 font-medium">{title}</p>
      <div className="text-muted-foreground">{children}</div>
    </div>
  );
}

/** Series color (validated blue, stepped for each theme). */
export const VIZ_VARS = "[--viz-series-1:#257de0] dark:[--viz-series-1:#338ced]";
