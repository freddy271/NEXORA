"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";

import type { Lookups } from "../../shared/types";
import type { DashboardData } from "../types";
import { WIDGETS, type Widget } from "../widgets";
import { WidgetEmpty } from "./widget-card";
import { CompletionTrendWidget } from "./widgets/completion-trend-widget";
import { CashFlowWidget, FinanceSummaryWidget, UnpaidInvoicesWidget } from "./widgets/finance-widgets";
import { KpisWidget } from "./widgets/kpis-widget";
import { PipelineWidget } from "./widgets/pipeline-widget";
import { ProjectProgressWidget } from "./widgets/project-progress-widget";
import { RecentActivityWidget, RecentContactsWidget } from "./widgets/recent-widgets";
import { TaskListWidget } from "./widgets/task-list-widget";
import { TaskStatusWidget } from "./widgets/task-status-widget";

export const WIDGET_LINKS: Partial<Record<Widget["type"], string>> = {
  "my-tasks": "/tasks",
  "upcoming-tasks": "/tasks",
  "task-status": "/tasks",
  "completion-trend": "/tasks",
  "project-progress": "/projects",
  "pipeline-by-stage": "/crm?tab=pipeline",
  "recent-contacts": "/crm?tab=contacts",
  "finance-summary": "/finance",
  "cash-flow": "/finance",
  "unpaid-invoices": "/finance/invoices",
};

export function WidgetRenderer({
  widget,
  data,
  lookups,
  canEdit,
  hasCrm,
  hasInvoices,
}: {
  widget: Widget;
  data: DashboardData;
  lookups: Lookups;
  canEdit: boolean;
  hasCrm: boolean;
  hasInvoices: boolean;
}) {
  if (WIDGETS[widget.type].feature === "crm" && !hasCrm) {
    return (
      <WidgetEmpty
        action={
          <Link href="/settings/billing" className="text-xs font-medium text-foreground hover:underline">
            See plans
          </Link>
        }
      >
        <LockKeyhole className="mx-auto mb-2 size-4" />
        CRM is available on Pro and above.
      </WidgetEmpty>
    );
  }
  if (WIDGETS[widget.type].feature === "invoices" && !hasInvoices) {
    return (
      <WidgetEmpty
        action={
          <Link href="/settings/billing" className="text-xs font-medium text-foreground hover:underline">
            See plans
          </Link>
        }
      >
        <LockKeyhole className="mx-auto mb-2 size-4" />
        Invoices are available on Pro and above.
      </WidgetEmpty>
    );
  }
  switch (widget.type) {
    case "kpis":
      return <KpisWidget data={data.kpis} compact={widget.size !== "lg"} hasCrm={hasCrm} />;
    case "my-tasks":
      return (
        <TaskListWidget
          tasks={data.myTasks}
          lookups={lookups}
          canEdit={canEdit}
          showAssignee={false}
          emptyText="No open tasks are assigned to you."
        />
      );
    case "upcoming-tasks":
      return (
        <TaskListWidget
          tasks={data.upcomingTasks}
          lookups={lookups}
          canEdit={canEdit}
          showAssignee
          emptyText="Nothing overdue or due in the next 7 days."
        />
      );
    case "task-status":
      return <TaskStatusWidget data={data.tasksByStatus} />;
    case "completion-trend":
      return <CompletionTrendWidget data={data.completionTrend} />;
    case "project-progress":
      return <ProjectProgressWidget projects={data.projects} />;
    case "pipeline-by-stage":
      return <PipelineWidget data={data.pipeline} />;
    case "recent-activity":
      return <RecentActivityWidget activities={data.activities} />;
    case "recent-contacts":
      return <RecentContactsWidget contacts={data.recentContacts} />;
    case "finance-summary":
      return <FinanceSummaryWidget data={data.finance} compact={widget.size !== "lg"} />;
    case "cash-flow":
      return <CashFlowWidget data={data.finance} />;
    case "unpaid-invoices":
      return <UnpaidInvoicesWidget data={data.finance} />;
  }
}
