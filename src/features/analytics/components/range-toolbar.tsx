"use client";

import { Download, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { RANGE_PRESETS, type RangePreset } from "../range";

export function RangeToolbar({
  preset,
  from,
  to,
  advanced,
  advancedPlanName,
}: {
  preset: RangePreset;
  from: string;
  to: string;
  advanced: boolean;
  advancedPlanName: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<RangePreset>(preset);
  const [custom, setCustom] = useState({ from, to });

  const go = (params: Record<string, string>) =>
    startTransition(() => router.replace(`${pathname}?${new URLSearchParams(params).toString()}`, { scroll: false }));

  const exportParams = new URLSearchParams(preset === "custom" ? { range: preset, from, to } : { range: preset });

  return (
    <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")} aria-busy={pending}>
      <Select
        value={selected}
        onValueChange={(v) => {
          const next = v as RangePreset;
          setSelected(next);
          if (next !== "custom") go({ range: next });
        }}
      >
        <SelectTrigger className="w-44" aria-label="Date range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {RANGE_PRESETS.map((p) => {
            const locked = p.advanced && !advanced;
            return (
              <SelectItem key={p.value} value={p.value} disabled={locked}>
                <span className="flex-1">{p.label}</span>
                {locked ? (
                  <span className="ml-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <LockKeyhole className="size-3" /> {advancedPlanName}
                  </span>
                ) : null}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>

      {selected === "custom" ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (custom.from && custom.to) go({ range: "custom", from: custom.from, to: custom.to });
          }}
        >
          <Input
            type="date"
            aria-label="From"
            className="w-38"
            value={custom.from}
            max={custom.to || undefined}
            onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
          />
          <span className="text-sm text-muted-foreground">to</span>
          <Input
            type="date"
            aria-label="To"
            className="w-38"
            value={custom.to}
            min={custom.from || undefined}
            onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
          />
          <Button type="submit" variant="secondary" disabled={!custom.from || !custom.to || pending}>
            Apply
          </Button>
        </form>
      ) : null}

      {advanced ? (
        <Button variant="outline" asChild>
          <a href={`/api/analytics/export?${exportParams.toString()}`} download>
            <Download /> Export CSV
          </a>
        </Button>
      ) : (
        <Button variant="outline" asChild>
          <Link href="/settings/billing" title={`CSV export is on ${advancedPlanName} and above`}>
            <LockKeyhole /> Export CSV
          </Link>
        </Button>
      )}
    </div>
  );
}
