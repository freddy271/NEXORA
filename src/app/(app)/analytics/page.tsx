import { Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/components/page-header";
import { RangeToolbar } from "@/features/analytics/components/range-toolbar";
import { SectionView } from "@/features/analytics/components/section-view";
import { loadAnalytics } from "@/features/analytics/queries";
import { describeRange, parseRange } from "@/features/analytics/range";
import { getModuleContext } from "@/features/shared/context";
import { hasFeature, minimumPlanFor } from "@/lib/billing/entitlements";
import { PLANS } from "@/lib/billing/plans";
import { getCurrentBilling } from "@/lib/billing/server";

export const metadata: Metadata = { title: "Analytics" };

type Params = { range?: string; from?: string; to?: string };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, ctx, billing] = await Promise.all([searchParams, getModuleContext(), getCurrentBilling()]);
  const advanced = hasFeature(billing.plan, "advancedAnalytics");
  const advancedPlanName = PLANS[minimumPlanFor("advancedAnalytics")].name;
  const { range, downgraded } = parseRange(params, { advanced });
  const sections = await loadAnalytics(ctx, range, billing.plan);

  return (
    <PageContainer className="max-w-7xl gap-8">
      <PageHeader
        title="Analytics"
        description={`${describeRange(range)}, compared with the ${range.days} days before.`}
        actions={
          <RangeToolbar
            key={`${range.preset}:${range.from}:${range.to}`}
            preset={range.preset}
            from={range.from}
            to={range.to}
            advanced={advanced}
            advancedPlanName={advancedPlanName}
          />
        }
      />
      {downgraded ? (
        <p className="-mt-4 flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0" />
          Longer and custom ranges are on {advancedPlanName} and above, so this shows the last 30 days.{" "}
          <Link href="/settings/billing" className="text-foreground hover:underline">
            Compare plans
          </Link>
        </p>
      ) : null}
      {sections.map((s) => (
        <SectionView key={s.id} section={s} />
      ))}
    </PageContainer>
  );
}
