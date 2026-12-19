"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

import { DueLabel } from "../../shared/components/due-label";
import { MemberAvatar } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { PRIORITY, TASK_STATUS } from "../../shared/options";
import type { Task } from "../../shared/types";
import { TaskLinks, type LookupMaps } from "./task-links";
import { TaskRowMenu } from "./task-row-menu";

export interface TaskHandlers {
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStatus: (task: Task, status: Task["status"]) => void;
}

export function TaskList({
  tasks,
  maps,
  canEdit,
  hideLinks,
  handlers,
}: {
  tasks: Task[];
  maps: LookupMaps;
  canEdit: boolean;
  hideLinks?: ("project" | "contact" | "company" | "deal")[];
  handlers: TaskHandlers;
}) {
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {tasks.map((task) => {
        const done = task.status === "done";
        const cancelled = task.status === "cancelled";
        return (
          <li
            key={task.id}
            className={cn(
              "group flex items-center gap-3 px-3 py-2.5 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/40",
              canEdit && "cursor-pointer",
            )}
            onClick={() => canEdit && handlers.onEdit(task)}
          >
            <Checkbox
              checked={done}
              disabled={!canEdit || cancelled}
              aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
              onClick={(e) => e.stopPropagation()}
              onCheckedChange={(checked) => handlers.onStatus(task, checked ? "done" : "todo")}
              className="rounded-full"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
              <span
                className={cn(
                  "truncate text-sm font-medium",
                  (done || cancelled) && "text-muted-foreground line-through decoration-muted-foreground/50",
                )}
              >
                {task.title}
              </span>
              <div className="flex min-w-0 items-center gap-1 sm:ml-auto">
                <TaskLinks task={task} maps={maps} hide={hideLinks} />
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-3 md:flex">
              {task.status !== "todo" && !done ? <OptionBadge option={TASK_STATUS.get(task.status)} /> : null}
              {task.priority === "high" || task.priority === "urgent" ? (
                <OptionBadge option={PRIORITY.get(task.priority)} dot={false} />
              ) : null}
              <DueLabel date={task.due_date} done={done || cancelled} className="w-28 justify-end" />
            </div>
            <div className="flex w-6 shrink-0 justify-center">
              <MemberAvatar member={task.assignee_id ? maps.members.get(task.assignee_id) : null} />
            </div>
            {canEdit ? (
              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                <TaskRowMenu
                  task={task}
                  onEdit={() => handlers.onEdit(task)}
                  onDelete={() => handlers.onDelete(task)}
                  onStatus={(s) => handlers.onStatus(task, s)}
                />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
