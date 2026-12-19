import { Building2, CheckSquare } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { DueLabel } from "../../shared/components/due-label";
import { MemberAvatar } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { PROJECT_STATUS, projectColorClass } from "../../shared/options";
import type { Lookups } from "../../shared/types";
import { progressPercent, type ProjectWithProgress } from "../progress";
import { ProgressBar } from "./project-progress";

export function ProjectCard({
  project,
  company,
  owner,
}: {
  project: ProjectWithProgress;
  company?: Lookups["companies"][number];
  owner?: Lookups["members"][number];
}) {
  const pct = progressPercent(project);
  const closed = project.status === "completed" || project.status === "cancelled";
  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex flex-col gap-4 rounded-xl border bg-card p-4 transition-all hover:border-foreground/15 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-start gap-3">
        <span className={cn("mt-1 size-2.5 shrink-0 rounded-sm", projectColorClass(project.color))} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold group-hover:underline group-hover:underline-offset-4">
            {project.name}
          </h3>
          {company ? (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
              <Building2 className="size-3" /> {company.name}
            </p>
          ) : null}
        </div>
        <OptionBadge option={PROJECT_STATUS.get(project.status)} />
      </div>

      {project.description ? (
        <p className="line-clamp-2 text-sm text-muted-foreground">{project.description}</p>
      ) : null}

      <div className="mt-auto space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CheckSquare className="size-3.5" />
            {project.task_done}/{project.task_total} tasks
          </span>
          <span className="font-medium text-foreground tabular-nums">{pct}%</span>
        </div>
        <ProgressBar value={pct} colorClass={projectColorClass(project.color)} />
        <div className="flex h-6 items-center justify-between">
          <DueLabel date={project.due_date} done={closed} />
          <MemberAvatar member={owner} />
        </div>
      </div>
    </Link>
  );
}
