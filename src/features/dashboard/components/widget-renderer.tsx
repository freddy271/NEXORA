"use client";

import type { Lookups } from "../../shared/types";
import type { DashboardData } from "../types";
import type { Widget } from "../widgets";
import { CompletionTrendWidget } from "./widgets/completion-trend-widget";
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
};

export function WidgetRenderer({
  widget,
  data,
  lookups,
  canEdit,
}: {
  widget: Widget;
  data: DashboardData;
  lookups: Lookups;
  canEdit: boolean;
}) {
  switch (widget.type) {
    case "kpis":
      return <KpisWidget data={data.kpis} compact={widget.size !== "lg"} />;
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
  }
}
