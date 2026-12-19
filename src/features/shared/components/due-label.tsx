import { CalendarClock } from "lucide-react";

import { cn } from "@/lib/utils";

import { describeDue } from "../format";

export function DueLabel({
  date,
  done = false,
  className,
}: {
  date: string | null;
  done?: boolean;
  className?: string;
}) {
  const due = describeDue(date);
  if (!due) return null;
  return (
    <span
      suppressHydrationWarning
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground",
        !done && due.overdue && "text-red-600 dark:text-red-400",
        !done && due.soon && "text-amber-600 dark:text-amber-400",
        className,
      )}
    >
      <CalendarClock className="size-3.5" />
      <span suppressHydrationWarning>{due.label}</span>
    </span>
  );
}
