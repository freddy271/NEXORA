import { AlertTriangle, CheckSquare, FolderKanban, Handshake, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { formatCurrency, formatNumber } from "../../../shared/format";
import type { DashboardData } from "../../types";

function Kpi({
  href,
  icon: Icon,
  label,
  value,
  hint,
  hintTone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  hintTone?: "warn";
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-2 rounded-lg p-3 transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </span>
      <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span
        className={cn(
          "flex items-center gap-1 text-xs text-muted-foreground",
          hintTone === "warn" && "text-amber-600 dark:text-amber-400",
        )}
      >
        {hintTone === "warn" ? <AlertTriangle className="size-3" /> : null}
        {hint}
      </span>
    </Link>
  );
}

export function KpisWidget({ data, compact, hasCrm }: { data: DashboardData["kpis"]; compact: boolean; hasCrm: boolean }) {
  return (
    <div className={cn("grid gap-1", compact ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
      <Kpi
        href="/tasks"
        icon={CheckSquare}
        label="Open tasks"
        value={formatNumber(data.openTasks)}
        hint={data.overdueTasks ? `${data.overdueTasks} overdue` : "Nothing overdue"}
        hintTone={data.overdueTasks ? "warn" : undefined}
      />
      <Kpi
        href="/projects"
        icon={FolderKanban}
        label="Open projects"
        value={formatNumber(data.activeProjects)}
        hint={data.projectsDueSoon ? `${data.projectsDueSoon} due within 7 days` : "None due this week"}
      />
      <Kpi
        href={hasCrm ? "/crm?tab=pipeline" : "/settings/billing"}
        icon={Handshake}
        label="Open pipeline"
        value={hasCrm ? formatCurrency(data.openPipeline, "USD", data.openPipeline >= 100_000) : "—"}
        hint={hasCrm ? `${data.openDeals} open ${data.openDeals === 1 ? "deal" : "deals"}` : "CRM is on Pro and above"}
      />
      <Kpi
        href={hasCrm ? "/crm?tab=pipeline" : "/settings/billing"}
        icon={Trophy}
        label="Won this month"
        value={hasCrm ? formatCurrency(data.wonThisMonth, "USD", data.wonThisMonth >= 100_000) : "—"}
        hint={hasCrm ? `${data.wonDealsThisMonth} ${data.wonDealsThisMonth === 1 ? "deal" : "deals"} closed` : "Upgrade to track sales"}
      />
    </div>
  );
}
