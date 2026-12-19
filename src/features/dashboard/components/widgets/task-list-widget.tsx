"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

import { DueLabel } from "../../../shared/components/due-label";
import { MemberAvatar } from "../../../shared/components/member-avatar";
import { OptionBadge } from "../../../shared/components/option-badge";
import { PRIORITY, projectColorClass } from "../../../shared/options";
import type { Lookups, Task } from "../../../shared/types";
import { setTaskStatus } from "../../../tasks/actions";
import { WidgetEmpty } from "../widget-card";

export function TaskListWidget({
  tasks,
  lookups,
  canEdit,
  showAssignee,
  emptyText,
}: {
  tasks: Task[];
  lookups: Lookups;
  canEdit: boolean;
  showAssignee: boolean;
  emptyText: string;
}) {
  const [done, setDone] = useState<Set<string>>(new Set());
  const projects = new Map(lookups.projects.map((p) => [p.id, p]));
  const members = new Map(lookups.members.map((m) => [m.user_id, m]));

  if (!tasks.length) {
    return (
      <WidgetEmpty
        action={
          <Link href="/tasks" className="text-xs font-medium text-foreground hover:underline">
            Go to tasks
          </Link>
        }
      >
        {emptyText}
      </WidgetEmpty>
    );
  }

  async function complete(task: Task, checked: boolean) {
    setDone((s) => {
      const next = new Set(s);
      if (checked) next.add(task.id);
      else next.delete(task.id);
      return next;
    });
    const result = await setTaskStatus(task.id, checked ? "done" : task.status);
    if (!result.ok) {
      toast.error(result.error);
      setDone((s) => {
        const next = new Set(s);
        next.delete(task.id);
        return next;
      });
    }
  }

  return (
    <ul className="-mx-2 flex flex-col">
      {tasks.map((t) => {
        const isDone = done.has(t.id);
        const project = t.project_id ? projects.get(t.project_id) : undefined;
        return (
          <li key={t.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/40">
            <Checkbox
              checked={isDone}
              disabled={!canEdit}
              onCheckedChange={(c) => complete(t, c === true)}
              aria-label={`Mark "${t.title}" as done`}
              className="rounded-full"
            />
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-sm", isDone && "text-muted-foreground line-through")}>{t.title}</p>
              {project ? (
                <Link
                  href={`/projects/${project.id}`}
                  className="flex items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
                >
                  <span className={cn("size-1.5 rounded-sm", projectColorClass(project.color))} />
                  {project.name}
                </Link>
              ) : null}
            </div>
            {t.priority === "urgent" || t.priority === "high" ? (
              <OptionBadge option={PRIORITY.get(t.priority)} dot={false} className="hidden sm:inline-flex" />
            ) : null}
            <DueLabel date={t.due_date} done={isDone} />
            {showAssignee ? (
              <MemberAvatar member={t.assignee_id ? members.get(t.assignee_id) : null} className="size-5" />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
