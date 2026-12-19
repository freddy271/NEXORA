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
import { Building2, CalendarClock, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { MemberAvatar } from "../../shared/components/member-avatar";
import { formatCurrency, formatDate } from "../../shared/format";
import { positionBetween } from "../../shared/position";
import type { Company, Deal, DealStage, Member } from "../../shared/types";

type Columns = Record<string, Deal[]>;

function stageAccent(stage: DealStage) {
  if (stage.is_won) return "bg-emerald-500";
  if (stage.is_lost) return "bg-muted-foreground/50";
  return "bg-blue-500";
}

export function PipelineBoard({
  stages,
  deals,
  companies,
  members,
  canEdit,
  onOpen,
  onAdd,
  onMove,
}: {
  stages: DealStage[];
  deals: Deal[];
  companies: Map<string, Pick<Company, "id" | "name">>;
  members: Map<string, Member>;
  canEdit: boolean;
  onOpen: (deal: Deal) => void;
  onAdd: (stageId: string) => void;
  onMove: (deal: Deal, stageId: string, position: number) => void;
}) {
  const grouped = useMemo(() => {
    const cols: Columns = Object.fromEntries(stages.map((s) => [s.id, [] as Deal[]]));
    for (const d of deals) cols[d.stage_id]?.push(d);
    for (const id of Object.keys(cols)) cols[id]!.sort((a, b) => a.position - b.position);
    return cols;
  }, [stages, deals]);

  const [dragColumns, setDragColumns] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragColumns ?? grouped;
  const stageIds = useMemo(() => new Set(stages.map((s) => s.id)), [stages]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findColumn = (cols: Columns, id: string) =>
    stageIds.has(id) ? id : Object.keys(cols).find((s) => cols[s]!.some((d) => d.id === id));

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
    setDragColumns(grouped);
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || !dragColumns) return;
    const from = findColumn(dragColumns, String(active.id));
    const to = findColumn(dragColumns, String(over.id));
    if (!from || !to || from === to) return;
    setDragColumns((cols) => {
      if (!cols) return cols;
      const moving = cols[from]!.find((d) => d.id === active.id);
      if (!moving) return cols;
      const target = cols[to]!;
      const overIndex = target.findIndex((d) => d.id === over.id);
      const at = overIndex >= 0 ? overIndex : target.length;
      return {
        ...cols,
        [from]: cols[from]!.filter((d) => d.id !== active.id),
        [to]: [...target.slice(0, at), { ...moving, stage_id: to }, ...target.slice(at)],
      };
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    const cols = dragColumns;
    setActiveId(null);
    setDragColumns(null);
    if (!over || !cols) return;
    const column = findColumn(cols, String(active.id));
    if (!column) return;
    const list = [...cols[column]!];
    const oldIndex = list.findIndex((d) => d.id === active.id);
    let newIndex = list.findIndex((d) => d.id === over.id);
    if (newIndex < 0) newIndex = oldIndex;
    const [moved] = list.splice(oldIndex, 1);
    list.splice(newIndex, 0, moved!);
    const original = deals.find((d) => d.id === active.id);
    if (!original) return;
    if (original.stage_id === column && newIndex === oldIndex) return;
    onMove(original, column, positionBetween(list[newIndex - 1]?.position, list[newIndex + 1]?.position));
  }

  const active = activeId ? deals.find((d) => d.id === activeId) : undefined;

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
      <div className="grid auto-cols-[minmax(250px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 [contain:inline-size]">
        {stages.map((stage) => {
          const list = columns[stage.id] ?? [];
          const total = list.reduce((sum, d) => sum + d.value, 0);
          return (
            <StageColumn
              key={stage.id}
              stage={stage}
              count={list.length}
              total={total}
              canEdit={canEdit}
              onAdd={() => onAdd(stage.id)}
              ids={list.map((d) => d.id)}
            >
              {list.map((deal) => (
                <SortableDeal key={deal.id} id={deal.id} disabled={!canEdit}>
                  <DealCard deal={deal} companies={companies} members={members} onOpen={onOpen} canEdit={canEdit} />
                </SortableDeal>
              ))}
            </StageColumn>
          );
        })}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="rotate-1 shadow-lg">
            <DealCard deal={active} companies={companies} members={members} onOpen={() => {}} canEdit={false} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function StageColumn({
  stage,
  count,
  total,
  canEdit,
  onAdd,
  ids,
  children,
}: {
  stage: DealStage;
  count: number;
  total: number;
  canEdit: boolean;
  onAdd: () => void;
  ids: string[];
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  return (
    <section
      ref={setNodeRef}
      aria-label={stage.name}
      className={cn(
        "flex min-h-72 flex-col rounded-xl border bg-muted/30 transition-colors",
        isOver && "border-primary/30 bg-muted/60",
      )}
    >
      <header className="space-y-1 px-3 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", stageAccent(stage))} />
          <h3 className="truncate text-sm font-medium">{stage.name}</h3>
          <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
          {canEdit ? (
            <Button
              variant="ghost"
              size="icon-xs"
              className="ml-auto text-muted-foreground"
              onClick={onAdd}
              aria-label={`Add deal to ${stage.name}`}
            >
              <Plus />
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatCurrency(total)}
          {!stage.is_won && !stage.is_lost ? ` · ${stage.probability}% likely` : null}
        </p>
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
          {children}
          {count === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
              {canEdit ? "Drop deals here" : "No deals"}
            </p>
          ) : null}
        </div>
      </SortableContext>
    </section>
  );
}

function SortableDeal({ id, disabled, children }: { id: string; disabled: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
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

function DealCard({
  deal,
  companies,
  members,
  onOpen,
  canEdit,
}: {
  deal: Deal;
  companies: Map<string, Pick<Company, "id" | "name">>;
  members: Map<string, Member>;
  onOpen: (deal: Deal) => void;
  canEdit: boolean;
}) {
  const company = deal.company_id ? companies.get(deal.company_id) : undefined;
  return (
    <article
      onClick={() => onOpen(deal)}
      className={cn(
        "cursor-pointer rounded-lg border bg-card p-3 shadow-xs transition-shadow hover:shadow-sm",
        canEdit && "active:cursor-grabbing",
      )}
    >
      <p className="text-sm leading-snug font-medium">{deal.title}</p>
      {company ? (
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">
          <Building2 className="size-3 shrink-0" />
          {company.name}
        </p>
      ) : null}
      <div className="mt-2.5 flex items-center gap-2">
        <span className="text-sm font-semibold tabular-nums">{formatCurrency(deal.value, deal.currency)}</span>
        {deal.expected_close_date ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="size-3" />
            {formatDate(deal.expected_close_date, "MMM d")}
          </span>
        ) : null}
        <MemberAvatar member={deal.owner_id ? members.get(deal.owner_id) : null} className="ml-auto size-5" />
      </div>
    </article>
  );
}
