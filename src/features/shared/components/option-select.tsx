"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { TONE_DOT, type Tone } from "../options";

const NONE = "__none__";

export interface SelectOption {
  value: string;
  label: string;
  tone?: Tone;
  swatchClass?: string;
}

/**
 * Select over a list of options. With `nullable`, adds a "None" entry that
 * maps to `null` (Radix Select does not allow empty-string values).
 */
export function OptionSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Select…",
  nullable = false,
  noneLabel = "None",
  disabled,
  invalid,
  className,
  size = "default",
}: {
  id?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  nullable?: boolean;
  noneLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  size?: "sm" | "default";
}) {
  return (
    <Select
      value={value ?? (nullable ? NONE : undefined)}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} aria-invalid={invalid || undefined} className={cn("w-full", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-72">
        {nullable ? (
          <>
            <SelectItem value={NONE}>
              <span className="text-muted-foreground">{noneLabel}</span>
            </SelectItem>
            {options.length ? <SelectSeparator /> : null}
          </>
        ) : null}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.tone || o.swatchClass ? (
              <span className={cn("size-2 shrink-0 rounded-full", o.swatchClass ?? TONE_DOT[o.tone!])} />
            ) : null}
            <span className="truncate">{o.label}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
