import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { ActivityTimeline } from "@/features/crm/components/activity-timeline";
import { AttachmentsPanel } from "@/features/documents/components/attachments-panel";
import { listDocuments } from "@/features/documents/queries";
import { listActivities } from "@/features/crm/queries";
import { ProjectActions } from "@/features/projects/components/project-actions";
import { ProgressBar } from "@/features/projects/components/project-progress";
import { progressPercent } from "@/features/projects/progress";
import { getProject } from "@/features/projects/queries";
import { Section, Stat } from "@/features/shared/components/detail";
import { memberName } from "@/features/shared/components/member-avatar";
import { OptionBadge } from "@/features/shared/components/option-badge";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { daysUntil, describeDue, formatCurrency, formatDate } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { PRIORITY, PROJECT_STATUS, projectColorClass } from "@/features/shared/options";
import { idSchema } from "@/features/shared/validation";
import { TasksView } from "@/features/tasks/components/tasks-view";
import { listTasks } from "@/features/tasks/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Project" };

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectPageContent params={params} />
    </Suspense>
  );
}

async function ProjectPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const ctx = await getModuleContext();
  const project = await getProject(ctx, id);
  if (!project) notFound();

  const [tasks, activities, files, lookups] = await Promise.all([
    listTasks(ctx, { projectId: id }),
    listActivities(ctx, { projectId: id }),
    listDocuments(ctx, { target: { field: "project_id", id } }),
    getLookups(ctx),
  ]);
  const editable = canWrite(ctx.role);
  const pct = progressPercent(project);
  const company = project.company_id ? lookups.companies.find((c) => c.id === project.company_id) : undefined;
  const owner = project.owner_id ? lookups.members.find((m) => m.user_id === project.owner_id) : undefined;
  const closed = project.status === "completed" || project.status === "cancelled";
  const dueDays = project.due_date ? daysUntil(project.due_date) : null;
  const overdueTasks = tasks.filter(
    (t) => t.due_date && t.status !== "done" && t.status !== "cancelled" && (describeDue(t.due_date)?.overdue ?? false),
  ).length;

  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href="/projects">
            <ArrowLeft /> Projects
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className={cn("mt-2 size-3 shrink-0 rounded", projectColorClass(project.color))} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
              <OptionBadge option={PROJECT_STATUS.get(project.status)} />
              {project.priority !== "medium" ? <OptionBadge option={PRIORITY.get(project.priority)} dot={false} /> : null}
            </div>
            <p className="text-sm text-muted-foreground">
              {company ? (
                <>
                  For{" "}
                  <Link href={`/crm/companies/${company.id}`} className="text-foreground hover:underline">
                    {company.name}
                  </Link>
                </>
              ) : (
                "Internal project"
              )}
              {owner ? ` · Owned by ${memberName(owner)}` : ""}
            </p>
            {project.description ? (
              <p className="max-w-3xl pt-2 text-sm whitespace-pre-wrap text-muted-foreground">{project.description}</p>
            ) : null}
          </div>
          {editable ? (
            <div className="flex gap-2">
              <ProjectActions project={project} lookups={lookups} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="col-span-2 rounded-xl border bg-card px-4 py-3 md:col-span-1">
          <div className="flex items-baseline justify-between">
            <p className="text-xs text-muted-foreground">Progress</p>
            <p className="text-lg font-semibold tabular-nums">{pct}%</p>
          </div>
          <ProgressBar value={pct} colorClass={projectColorClass(project.color)} className="mt-2" />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {project.task_done} of {project.task_total} tasks done
          </p>
        </div>
        <Stat
          label="Due"
          value={project.due_date ? formatDate(project.due_date, "MMM d") : "No date"}
          hint={
            closed ? (
              PROJECT_STATUS.get(project.status).label
            ) : dueDays === null ? undefined : dueDays < 0 ? (
              <span className="text-red-600 dark:text-red-400">{-dueDays} days overdue</span>
            ) : dueDays === 0 ? (
              "Due today"
            ) : (
              `In ${dueDays} ${dueDays === 1 ? "day" : "days"}`
            )
          }
        />
        <Stat label="Overdue tasks" value={overdueTasks} />
        <Stat label="Budget" value={project.budget != null ? formatCurrency(project.budget) : "—"} />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Section title="Tasks" count={tasks.length}>
          <TasksView
            embedded
            tasks={tasks}
            lookups={lookups}
            canEdit={editable}
            currentUserId={ctx.userId}
            defaults={{ project_id: project.id, company_id: project.company_id }}
            hideLinks={["project"]}
          />
        </Section>
        <div className="flex min-w-0 flex-col gap-8">
          <AttachmentsPanel target={{ field: "project_id", id: project.id }} initial={files} canEdit={editable} />
          <Section title="Notes & activity">
            <ActivityTimeline
              activities={activities}
              link={{ project_id: project.id }}
              members={lookups.members}
              canEdit={editable}
            />
          </Section>
        </div>
      </div>
    </PageContainer>
  );
}
