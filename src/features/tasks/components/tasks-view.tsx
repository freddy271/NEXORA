"use client";

import { CheckSquare, Columns3, List, Plus, Search, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { useStoredChoice } from "../../shared/components/use-stored-choice";
import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { EmptyState } from "../../shared/components/empty-state";
import { OptionSelect } from "../../shared/components/option-select";
import { PRIORITY, projectColorClass, TASK_STATUS, type TaskStatus } from "../../shared/options";
import type { Lookups, Task } from "../../shared/types";
import { deleteTask, moveTask, setTaskStatus } from "../actions";
import { TaskBoard } from "./task-board";
import { TaskFormDialog, type TaskDefaults } from "./task-form-dialog";
import { buildLookupMaps } from "./task-links";
import { TaskList, type TaskHandlers } from "./task-list";

type View = "list" | "board";
type StatusFilter = "open" | "all" | TaskStatus;
type AssigneeFilter = "all" | "me" | "unassigned";

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
const STATUS_RANK = { in_progress: 0, in_review: 1, todo: 2, done: 3, cancelled: 4 } as const;

function sortForList(a: Task, b: Task) {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    b.created_at.localeCompare(a.created_at)
  );
}

export function TasksView({
  tasks: initialTasks,
  lookups,
  canEdit,
  currentUserId,
  defaults,
  embedded = false,
  hideLinks,
}: {
  tasks: Task[];
  lookups: Lookups;
  canEdit: boolean;
  currentUserId: string | null;
  /** Pre-filled links for new tasks (e.g. the project being viewed). */
  defaults?: TaskDefaults;
  /** Compact mode for detail pages: no board, fewer filters. */
  embedded?: boolean;
  hideLinks?: ("project" | "contact" | "company" | "deal")[];
}) {
  // Local copy for optimistic updates; re-synced whenever the server sends new data.
  const [tasks, setTasks] = useState(initialTasks);
  const [synced, setSynced] = useState(initialTasks);
  if (initialTasks !== synced) {
    setSynced(initialTasks);
    setTasks(initialTasks);
  }

  const [storedView, changeView] = useStoredChoice<View>("nexora:tasks-view", ["list", "board"], "list");
  const view: View = embedded ? "list" : storedView;

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("open");
  const [priority, setPriority] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [assignee, setAssignee] = useState<AssigneeFilter>("all");

  const [editing, setEditing] = useState<Task | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [newDefaults, setNewDefaults] = useState<TaskDefaults | undefined>(defaults);
  const [deleting, setDeleting] = useState<Task | null>(null);

  const maps = useMemo(() => buildLookupMaps(lookups), [lookups]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (view === "list") {
        if (status === "open" && (t.status === "done" || t.status === "cancelled")) return false;
        if (status !== "open" && status !== "all" && t.status !== status) return false;
      }
      if (priority && t.priority !== priority) return false;
      if (projectId && t.project_id !== projectId) return false;
      if (assignee === "me" && t.assignee_id !== currentUserId) return false;
      if (assignee === "unassigned" && t.assignee_id) return false;
      if (q && !t.title.toLowerCase().includes(q) && !(t.description ?? "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, view, status, priority, projectId, assignee, currentUserId, search]);

  const listTasks = useMemo(() => [...filtered].sort(sortForList), [filtered]);
  const hasFilters = Boolean(search || priority || projectId || assignee !== "all" || status !== "open");

  function patch(id: string, changes: Partial<Task>) {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...changes } : t)));
  }

  const handlers: TaskHandlers = {
    onEdit: (task) => {
      setEditing(task);
      setFormOpen(true);
    },
    onDelete: (task) => setDeleting(task),
    onStatus: async (task, next) => {
      if (task.status === next) return;
      const previous = task.status;
      patch(task.id, { status: next });
      const result = await setTaskStatus(task.id, next);
      if (!result.ok) {
        patch(task.id, { status: previous });
        toast.error(result.error);
      }
    },
  };

  async function onMove(task: Task, next: TaskStatus, position: number) {
    const previous = { status: task.status, position: task.position };
    patch(task.id, { status: next, position });
    const result = await moveTask({ id: task.id, status: next, position });
    if (!result.ok) {
      patch(task.id, previous);
      toast.error(result.error);
    }
  }

  function openNew(statusDefault?: TaskStatus) {
    setEditing(null);
    setNewDefaults({ ...defaults, ...(statusDefault ? { status: statusDefault } : {}) });
    setFormOpen(true);
  }

  const showBoard = !embedded && view === "board";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks"
            aria-label="Search tasks"
            className="pl-8"
          />
        </div>
        {!showBoard ? (
          <OptionSelect
            className="w-36"
            value={status}
            onChange={(v) => setStatus((v ?? "open") as StatusFilter)}
            options={[
              { value: "open", label: "Open" },
              { value: "all", label: "All statuses" },
              ...TASK_STATUS.options,
            ]}
          />
        ) : null}
        {!embedded ? (
          <>
            <OptionSelect
              className="w-36"
              nullable
              noneLabel="Any priority"
              placeholder="Any priority"
              value={priority}
              onChange={setPriority}
              options={PRIORITY.options}
            />
            {lookups.projects.length ? (
              <OptionSelect
                className="w-44"
                nullable
                noneLabel="All projects"
                placeholder="All projects"
                value={projectId}
                onChange={setProjectId}
                options={lookups.projects.map((p) => ({
                  value: p.id,
                  label: p.name,
                  swatchClass: projectColorClass(p.color),
                }))}
              />
            ) : null}
            <OptionSelect
              className="w-36"
              value={assignee}
              onChange={(v) => setAssignee((v ?? "all") as AssigneeFilter)}
              options={[
                { value: "all", label: "Everyone" },
                { value: "me", label: "Assigned to me" },
                { value: "unassigned", label: "Unassigned" },
              ]}
            />
          </>
        ) : null}

        <div className="ml-auto flex items-center gap-2">
          {!embedded ? (
            <div className="flex rounded-lg border p-0.5" role="group" aria-label="View">
              {(
                [
                  ["list", List, "List"],
                  ["board", Columns3, "Board"],
                ] as const
              ).map(([v, Icon, label]) => (
                <Button
                  key={v}
                  size="sm"
                  variant="ghost"
                  aria-pressed={view === v}
                  onClick={() => changeView(v)}
                  className={cn("h-7 text-muted-foreground", view === v && "bg-muted text-foreground")}
                >
                  <Icon /> {label}
                </Button>
              ))}
            </div>
          ) : null}
          {canEdit ? (
            <Button onClick={() => openNew()} size={embedded ? "sm" : "default"}>
              <Plus /> New task
            </Button>
          ) : null}
        </div>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          compact={embedded}
          title="No tasks yet"
          description={
            canEdit
              ? "Create a task to start tracking work. Link it to a project or customer to see it everywhere."
              : "Tasks created by your team will appear here."
          }
          action={
            canEdit ? (
              <Button size="sm" onClick={() => openNew()}>
                <Plus /> New task
              </Button>
            ) : null
          }
        />
      ) : showBoard ? (
        <TaskBoard
          tasks={filtered}
          maps={maps}
          canEdit={canEdit}
          hideLinks={hideLinks}
          handlers={handlers}
          onMove={onMove}
          onAdd={openNew}
        />
      ) : listTasks.length === 0 ? (
        <EmptyState
          icon={SearchX}
          compact
          title={status === "open" && !hasFilters ? "All caught up" : "No matching tasks"}
          description={
            status === "open" && !hasFilters
              ? "Every task here is done. Switch to All statuses to see completed work."
              : "Try a different search or clear the filters."
          }
          action={
            hasFilters ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setStatus("open");
                  setPriority(null);
                  setProjectId(null);
                  setAssignee("all");
                }}
              >
                Clear filters
              </Button>
            ) : null
          }
        />
      ) : (
        <TaskList tasks={listTasks} maps={maps} canEdit={canEdit} hideLinks={hideLinks} handlers={handlers} />
      )}

      <TaskFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editing}
        defaults={newDefaults}
        lookups={lookups}
        onSaved={(saved) =>
          setTasks((ts) => (ts.some((t) => t.id === saved.id) ? ts.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...ts]))
        }
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete task?"
        description={
          <>
            <span className="font-medium text-foreground">{deleting?.title}</span> will be permanently deleted.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteTask(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          setTasks((ts) => ts.filter((t) => t.id !== deleting.id));
          toast.success("Task deleted");
        }}
      />
    </div>
  );
}
