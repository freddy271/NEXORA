import { cn } from "@/lib/utils";

import { TONE_CLASS, TONE_DOT, type Tone } from "../options";

export function OptionBadge({
  option,
  className,
  dot = true,
}: {
  option: { label: string; tone: Tone } | undefined;
  className?: string;
  dot?: boolean;
}) {
  if (!option) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 rounded-md border px-1.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASS[option.tone],
        className,
      )}
    >
      {dot ? <span className={cn("size-1.5 rounded-full", TONE_DOT[option.tone])} /> : null}
      {option.label}
    </span>
  );
}
