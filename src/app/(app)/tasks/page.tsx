import type { Metadata } from "next";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer, PageHeader } from "@/components/page-header";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { listTasks } from "@/features/tasks/queries";

export const metadata: Metadata = { title: "Tasks" };

export default function TasksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TasksPageContent />
    </Suspense>
  );
}

async function TasksPageContent() {
  const ctx = await getModuleContext();
  const [tasks, lookups] = await Promise.all([listTasks(ctx), getLookups(ctx)]);
  const open = tasks.filter((t) => t.status !== "done" && t.status !== "cancelled").length;

  return (
    <PageContainer className="max-w-7xl">
      <PageHeader
        title="Tasks"
        description={tasks.length ? `${open} open of ${tasks.length} total` : "Plan, prioritize and track work across your business."}
      />
      <TasksView tasks={tasks} lookups={lookups} canEdit={canWrite(ctx.role)} currentUserId={ctx.userId} />
    </PageContainer>
  );
}
