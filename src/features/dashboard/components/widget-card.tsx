import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function WidgetCard({
  title,
  href,
  hrefLabel = "View all",
  controls,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  href?: string;
  hrefLabel?: string;
  /** Edit-mode controls (drag handle, size, remove). */
  controls?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <div className={cn("flex h-full min-h-0 flex-col rounded-xl border bg-card", className)}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
        <h2 className="truncate text-sm font-medium">{title}</h2>
        <div className="ml-auto flex items-center gap-1">
          {controls ??
            (href ? (
              <Link
                href={href}
                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {hrefLabel} <ArrowUpRight className="size-3" />
              </Link>
            ) : null)}
        </div>
      </div>
      <div className={cn("min-h-0 flex-1 p-4", bodyClassName)}>{children}</div>
    </div>
  );
}

export function WidgetEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
      <p className="max-w-60">{children}</p>
      {action}
    </div>
  );
}
