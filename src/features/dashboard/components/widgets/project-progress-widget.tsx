import Link from "next/link";

import { cn } from "@/lib/utils";

import { ProgressBar } from "../../../projects/components/project-progress";
import { progressPercent, type ProjectWithProgress } from "../../../projects/progress";
import { DueLabel } from "../../../shared/components/due-label";
import { projectColorClass } from "../../../shared/options";
import { WidgetEmpty } from "../widget-card";

export function ProjectProgressWidget({ projects }: { projects: ProjectWithProgress[] }) {
  if (!projects.length) {
    return (
      <WidgetEmpty
        action={
          <Link href="/projects" className="text-xs font-medium text-foreground hover:underline">
            Create a project
          </Link>
        }
      >
        No open projects.
      </WidgetEmpty>
    );
  }
  return (
    <ul className="-mx-2 flex flex-col">
      {projects.map((p) => {
        const pct = progressPercent(p);
        return (
          <li key={p.id}>
            <Link href={`/projects/${p.id}`} className="flex flex-col gap-1.5 rounded-md px-2 py-2 hover:bg-muted/40">
              <div className="flex items-center gap-2">
                <span className={cn("size-2 shrink-0 rounded-sm", projectColorClass(p.color))} />
                <span className="flex-1 truncate text-sm font-medium">{p.name}</span>
                <DueLabel date={p.due_date} />
                <span className="w-9 text-right text-xs font-medium tabular-nums">{pct}%</span>
              </div>
              <ProgressBar value={pct} colorClass={projectColorClass(p.color)} className="h-1" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
