"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, LayoutGrid, Loader2, Plus, RotateCcw, Settings2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { minimumPlanFor } from "@/lib/billing/entitlements";
import { PLANS, type Feature } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

import { EmptyState } from "../../shared/components/empty-state";
import type { Lookups } from "../../shared/types";
import { saveDashboardLayout } from "../actions";
import type { DashboardData } from "../types";
import { DEFAULT_LAYOUT, WIDGET_TYPES, WIDGETS, type Widget, type WidgetSize } from "../widgets";
import { WidgetCard } from "./widget-card";
import { WIDGET_LINKS, WidgetRenderer } from "./widget-renderer";

const SIZE_CLASS: Record<WidgetSize, string> = {
  sm: "col-span-1",
  md: "col-span-1 md:col-span-2",
  lg: "col-span-1 md:col-span-2 xl:col-span-4",
};
const SIZE_LABEL: Record<WidgetSize, string> = { sm: "Small", md: "Medium", lg: "Wide" };

type SaveState = "idle" | "saving" | "saved" | "error";

export function DashboardGrid({
  initialLayout,
  data,
  lookups,
  canEdit,
  hasCrm,
  enabledFeatures,
  headerSlot,
}: {
  initialLayout: Widget[];
  data: DashboardData;
  lookups: Lookups;
  canEdit: boolean;
  /** Whether the workspace's plan includes the CRM. */
  hasCrm: boolean;
  /** Paid features included in the workspace's plan (gates widgets). */
  enabledFeatures: readonly Feature[];
  /** Rendered at the left of the toolbar (e.g. greeting). */
  headerSlot?: React.ReactNode;
}) {
  const [layout, setLayout] = useState(initialLayout);
  const [editing, setEditing] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(layout);
  const dirty = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function persist(next: Widget[]) {
    setSaveState("saving");
    const result = await saveDashboardLayout(next);
    if (latest.current !== next) return; // a newer change is queued
    if (result.ok) {
      dirty.current = false;
      setSaveState("saved");
    } else {
      setSaveState("error");
      toast.error(result.error);
    }
  }

  function update(next: Widget[]) {
    setLayout(next);
    latest.current = next;
    dirty.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(next), 600);
  }

  // Flush a pending save when leaving the page.
  useEffect(() => {
    return () => {
      if (saveTimer.current && dirty.current) {
        clearTimeout(saveTimer.current);
        void saveDashboardLayout(latest.current);
      }
    };
  }, []);

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = layout.findIndex((w) => w.id === active.id);
    const to = layout.findIndex((w) => w.id === over.id);
    if (from < 0 || to < 0) return;
    update(arrayMove(layout, from, to));
  }

  const present = new Set(layout.map((w) => w.type));
  const available = WIDGET_TYPES.filter((t) => !present.has(t));

  function addWidget(type: Widget["type"]) {
    update([...layout, { id: crypto.randomUUID(), type, size: WIDGETS[type].defaultSize }]);
    toast.success(`${WIDGETS[type].title} added`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">{headerSlot}</div>
        {editing ? (
          <>
            <span className="mr-1 flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
              {saveState === "saving" ? (
                <>
                  <Loader2 className="size-3 animate-spin" /> Saving…
                </>
              ) : saveState === "saved" ? (
                <>
                  <Check className="size-3" /> Saved
                </>
              ) : saveState === "error" ? (
                <span className="text-destructive">Not saved</span>
              ) : null}
            </span>
            <Button variant="ghost" onClick={() => update(DEFAULT_LAYOUT)}>
              <RotateCcw /> Reset
            </Button>
            <Button variant="outline" onClick={() => setPickerOpen(true)} disabled={!available.length}>
              <Plus /> Add widget
            </Button>
            <Button onClick={() => setEditing(false)}>
              <Check /> Done
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Settings2 /> Customize
          </Button>
        )}
      </div>

      {layout.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="Your dashboard is empty"
          description="Add widgets to see tasks, projects and pipeline at a glance."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditing(true);
                setPickerOpen(true);
              }}
            >
              <Plus /> Add widget
            </Button>
          }
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={layout.map((w) => w.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {layout.map((w) => (
                <SortableWidget key={w.id} widget={w} editing={editing}>
                  {(handle) => (
                    <WidgetCard
                      title={WIDGETS[w.type].title}
                      href={WIDGET_LINKS[w.type]}
                      className={cn(editing && "ring-1 ring-primary/10")}
                      bodyClassName={w.type === "kpis" || w.type === "finance-summary" ? "p-2" : undefined}
                      controls={
                        editing ? (
                          <>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="xs" className="text-muted-foreground">
                                  {SIZE_LABEL[w.size]}
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel className="text-xs text-muted-foreground">Size</DropdownMenuLabel>
                                <DropdownMenuRadioGroup
                                  value={w.size}
                                  onValueChange={(size) =>
                                    update(layout.map((x) => (x.id === w.id ? { ...x, size: size as WidgetSize } : x)))
                                  }
                                >
                                  {WIDGETS[w.type].sizes.map((s) => (
                                    <DropdownMenuRadioItem key={s} value={s}>
                                      {SIZE_LABEL[s]}
                                    </DropdownMenuRadioItem>
                                  ))}
                                </DropdownMenuRadioGroup>
                              </DropdownMenuContent>
                            </DropdownMenu>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              className="text-muted-foreground"
                              aria-label={`Remove ${WIDGETS[w.type].title}`}
                              onClick={() => update(layout.filter((x) => x.id !== w.id))}
                            >
                              <X />
                            </Button>
                            {handle}
                          </>
                        ) : undefined
                      }
                    >
                      <WidgetRenderer widget={w} data={data} lookups={lookups} canEdit={canEdit && !editing} hasCrm={hasCrm} enabledFeatures={enabledFeatures} />
                    </WidgetCard>
                  )}
                </SortableWidget>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <Sheet open={pickerOpen} onOpenChange={setPickerOpen}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Add widgets</SheetTitle>
            <SheetDescription>Pick what you want to see. You can rearrange and resize widgets any time.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-2 overflow-y-auto px-4 pb-4">
            {available.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Every widget is already on your dashboard.</p>
            ) : (
              available.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addWidget(type)}
                  className="group flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:border-foreground/20 hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      {WIDGETS[type].title}
                      {WIDGETS[type].feature && !enabledFeatures.includes(WIDGETS[type].feature) ? (
                        <span className="rounded border px-1 text-[10px] font-medium text-muted-foreground">
                          {PLANS[minimumPlanFor(WIDGETS[type].feature)].name}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{WIDGETS[type].description}</p>
                    <p className="mt-1.5 text-[11px] font-medium tracking-wide text-muted-foreground/80 uppercase">
                      {WIDGETS[type].module}
                    </p>
                  </div>
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md border text-muted-foreground transition-colors group-hover:bg-background group-hover:text-foreground">
                    <Plus className="size-4" />
                  </span>
                </button>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SortableWidget({
  widget,
  editing,
  children,
}: {
  widget: Widget;
  editing: boolean;
  children: (handle: React.ReactNode) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
    disabled: !editing,
  });
  const fixedHeight = widget.type !== "kpis" && widget.type !== "finance-summary";
  const handle = (
    <button
      ref={setActivatorNodeRef}
      type="button"
      className="flex size-6 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
      aria-label={`Move ${WIDGETS[widget.type].title}`}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-4" />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        SIZE_CLASS[widget.size],
        fixedHeight && "h-[340px]",
        isDragging && "z-10 opacity-80 shadow-lg",
      )}
    >
      {children(handle)}
    </div>
  );
}
