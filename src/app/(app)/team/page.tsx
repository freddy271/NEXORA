import { startOfYear, format } from "date-fns";
import type { Metadata } from "next";
import { Suspense } from "react";

import { PageContainer, PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { findNavItem } from "@/config/navigation";
import { getModuleContext } from "@/features/shared/context";
import { getMembers } from "@/features/shared/lookups";
import { TeamView, type TeamTab } from "@/features/team/components/team-view";
import { listDepartments, listEmployees, listTimeOff } from "@/features/team/queries";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";

const item = findNavItem("/team");

export const metadata: Metadata = { title: item.title };

const TABS: TeamTab[] = ["people", "time-off", "departments", "members"];

export default function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamContent searchParams={searchParams} />
    </Suspense>
  );
}

async function TeamContent({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [{ tab }, ctx, billing] = await Promise.all([searchParams, getModuleContext(), getCurrentBilling()]);
  const hasTeam = hasFeature(billing.plan, "team");
  const yearStart = format(startOfYear(new Date()), "yyyy-MM-dd");
  const [employees, departments, timeOff, members] = await Promise.all([
    hasTeam ? listEmployees(ctx) : [],
    hasTeam ? listDepartments(ctx) : [],
    hasTeam ? listTimeOff(ctx, { from: yearStart }) : [],
    getMembers(ctx),
  ]);
  const requested = TABS.includes(tab as TeamTab) ? (tab as TeamTab) : null;

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader title={item.title} description={item.description} />
      <TeamView
        initialTab={requested ?? (hasTeam ? "people" : "members")}
        employees={employees}
        departments={departments}
        timeOff={timeOff}
        members={members}
        currentUserId={ctx.userId}
        role={ctx.role}
        hasTeam={hasTeam}
      />
    </PageContainer>
  );
}
