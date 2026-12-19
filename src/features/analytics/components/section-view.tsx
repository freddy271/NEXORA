import { CircleAlert, LockKeyhole } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { minimumPlanFor } from "@/lib/billing/entitlements";
import { FEATURES, PLANS } from "@/lib/billing/plans";

import type { Section } from "../types";
import { ChartCard } from "./chart-card";
import { MetricTile } from "./metric-tile";

export function SectionView({ section }: { section: Section }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby={`section-${section.id}`}>
      <div>
        <h2 id={`section-${section.id}`} className="text-base font-semibold tracking-tight">
          {section.title}
        </h2>
        <p className="text-sm text-muted-foreground">{section.description}</p>
      </div>

      {section.status === "locked" ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed px-5 py-6 sm:flex-row sm:items-center">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/50">
            <LockKeyhole className="size-4 text-muted-foreground" />
          </span>
          <p className="flex-1 text-sm text-muted-foreground">
            {FEATURES[section.feature]} is available on {PLANS[minimumPlanFor(section.feature)].name} and above. Upgrade to see{" "}
            {section.title.toLowerCase()} analytics here.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link href="/settings/billing">Compare plans</Link>
          </Button>
        </div>
      ) : section.status === "error" ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed px-5 py-6 text-sm text-muted-foreground">
          <CircleAlert className="size-4 shrink-0" />
          These numbers couldn&apos;t be loaded. Refresh the page to try again.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {section.data.metrics.map((m) => (
              <MetricTile key={m.id} metric={m} />
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {section.data.charts.map((c) => (
              <ChartCard key={c.id} chart={c} className={c.kind === "timeseries" ? "lg:col-span-2" : undefined} />
            ))}
          </div>
          {section.data.truncated ? (
            <p className="text-xs text-muted-foreground">Very large period: some numbers count only the first 10,000 records.</p>
          ) : null}
        </>
      )}
    </section>
  );
}
