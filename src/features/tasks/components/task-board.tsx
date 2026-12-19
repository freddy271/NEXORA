"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { DueLabel } from "../../shared/components/due-label";
import { MemberAvatar } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { positionBetween } from "../../shared/position";
import { PRIORITY, TASK_STATUS, TONE_DOT, type TaskStatus } from "../../shared/options";
import type { Task } from "../../shared/types";
import type { TaskHandlers } from "./task-list";
import { TaskLinks, type LookupMaps } from "./task-links";
import { TaskRowMenu } from "./task-row-menu";

const BOARD_COLUMNS: TaskStatus[] = ["todo", "in_progress", "in_review", "done"];

type Columns = Record<TaskStatus, Task[]>;

function groupTasks(tasks: Task[]): Columns {
  const columns = Object.fromEntries(TASK_STATUS.values.map((s) => [s, [] as Task[]])) as unknown as Columns;
  for (const t of tasks) columns[t.status].push(t);
  for (const s of TASK_STATUS.values) columns[s].sort((a, b) => a.position - b.position);
  return columns;
}

export function TaskBoard({
  tasks,
  maps,
  canEdit,
  hideLinks,
  handlers,
  onMove,
  onAdd,
}: {
  tasks: Task[];
  maps: LookupMaps;
  canEdit: boolean;
  hideLinks?: ("project" | "contact" | "company" | "deal")[];
  handlers: TaskHandlers;
  onMove: (task: Task, status: TaskStatus, position: number) => void;
  onAdd: (status: TaskStatus) => void;
}) {
  const grouped = useMemo(() => groupTasks(tasks), [tasks]);
  // While dragging, the board renders from a local copy so cards can cross columns.
  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragColumns ?? grouped;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findColumn = (cols: Columns, id: string): TaskStatus | undefined => {
    if ((BOARD_COLUMNS as string[]).includes(id)) return id as TaskStatus;
    return BOARD_COLUMNS.find((s) => cols[s].some((t) => t.id === id));
  };

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
    setDragColumns(grouped);
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over || !dragColumns) return;
    const from = findColumn(dragColumns, String(active.id));
    const to = findColumn(dragColumns, String(over.id));
    if (!from || !to || from === to) return;

    setDragColumns((cols) => {
      if (!cols) return cols;
      const moving = cols[from].find((t) => t.id === active.id);
      if (!moving) return cols;
      const target = cols[to];
      const overIndex = target.findIndex((t) => t.id === over.id);
      const insertAt = overIndex >= 0 ? overIndex : target.length;
      return {
        ...cols,
        [from]: cols[from].filter((t) => t.id !== active.id),
        [to]: [...target.slice(0, insertAt), { ...moving, status: to }, ...target.slice(insertAt)],
      };
    });
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    const cols = dragColumns;
    setActiveId(null);
    setDragColumns(null);
    if (!over || !cols) return;

    const column = findColumn(cols, String(active.id));
    if (!column) return;
    const list = [...cols[column]];
    const oldIndex = list.findIndex((t) => t.id === active.id);
    let newIndex = list.findIndex((t) => t.id === over.id);
    if (newIndex < 0) newIndex = oldIndex;
    const [moved] = list.splice(oldIndex, 1);
    list.splice(newIndex, 0, moved!);

    const original = tasks.find((t) => t.id === active.id);
    if (!original) return;
    const position = positionBetween(list[newIndex - 1]?.position, list[newIndex + 1]?.position);
    if (original.status === column && newIndex === oldIndex) return;
    onMove(original, column, position);
  }

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={canEdit ? onDragStart : undefined}
      onDragOver={canEdit ? onDragOver : undefined}
      onDragEnd={canEdit ? onDragEnd : undefined}
      onDragCancel={() => {
        setActiveId(null);
        setDragColumns(null);
      }}
    >
      <div className="grid auto-cols-[minmax(260px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 [contain:inline-size]">
        {BOARD_COLUMNS.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            tasks={columns[status]}
            canEdit={canEdit}
            onAdd={() => onAdd(status)}
          >
            {columns[status].map((task) => (
              <SortableCard key={task.id} task={task} disabled={!canEdit}>
                <TaskCard task={task} maps={maps} canEdit={canEdit} hideLinks={hideLinks} handlers={handlers} />
              </SortableCard>
            ))}
          </BoardColumn>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {activeTask ? (
          <div className="rotate-1 cursor-grabbing shadow-lg">
            <TaskCard task={activeTask} maps={maps} canEdit={false} hideLinks={hideLinks} handlers={handlers} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function BoardColumn({
  status,
  tasks,
  canEdit,
  onAdd,
  children,
}: {
  status: TaskStatus;
  tasks: Task[];
  canEdit: boolean;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const option = TASK_STATUS.get(status);
  return (
    <section
      ref={setNodeRef}
      aria-label={option.label}
      className={cn(
        "flex min-h-64 flex-col rounded-xl border bg-muted/30 transition-colors",
        isOver && "border-primary/30 bg-muted/60",
      )}
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <span className={cn("size-2 rounded-full", TONE_DOT[option.tone])} />
        <h3 className="text-sm font-medium">{option.label}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{tasks.length}</span>
        {canEdit ? (
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-auto text-muted-foreground"
            onClick={onAdd}
            aria-label={`Add task to ${option.label}`}
          >
            <Plus />
          </Button>
        ) : null}
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
          {children}
          {tasks.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
              {canEdit ? "Drop tasks here" : "No tasks"}
            </p>
          ) : null}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableCard({ task, disabled, children }: { task: Task; disabled: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}

function TaskCard({
  task,
  maps,
  canEdit,
  hideLinks,
  handlers,
}: {
  task: Task;
  maps: LookupMaps;
  canEdit: boolean;
  hideLinks?: ("project" | "contact" | "company" | "deal")[];
  handlers: TaskHandlers;
}) {
  const done = task.status === "done";
  return (
    <article
      className={cn(
        "group rounded-lg border bg-card p-3 text-left shadow-xs transition-shadow hover:shadow-sm",
        canEdit && "cursor-grab active:cursor-grabbing",
      )}
      onClick={() => canEdit && handlers.onEdit(task)}
    >
      <div className="flex items-start gap-2">
        <p className={cn("flex-1 text-sm leading-snug font-medium", done && "text-muted-foreground line-through")}>
          {task.title}
        </p>
        {canEdit ? (
          <div
            className="-mt-1 -mr-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <TaskRowMenu
              task={task}
              onEdit={() => handlers.onEdit(task)}
              onDelete={() => handlers.onDelete(task)}
              onStatus={(s) => handlers.onStatus(task, s)}
            />
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 -ml-1.5 flex flex-wrap items-center gap-0.5">
        <TaskLinks task={task} maps={maps} hide={hideLinks} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        {task.priority !== "medium" ? <OptionBadge option={PRIORITY.get(task.priority)} dot={false} /> : null}
        <DueLabel date={task.due_date} done={done} />
        <MemberAvatar
          member={task.assignee_id ? maps.members.get(task.assignee_id) : null}
          className="ml-auto size-5"
        />
      </div>
    </article>
  );
}
