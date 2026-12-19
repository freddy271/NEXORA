import { cn } from "@/lib/utils";

export function ProgressBar({ value, className, colorClass = "bg-primary" }: { value: number; className?: string; colorClass?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500", colorClass)} style={{ width: `${pct}%` }} />
    </div>
  );
}
