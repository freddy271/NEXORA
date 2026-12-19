import "server-only";

import { differenceInCalendarDays, format } from "date-fns";
import { CircleCheckBig } from "lucide-react";

import { getMembers } from "../../shared/lookups";
import { memberName } from "../../shared/components/member-avatar";
import { PRIORITY } from "../../shared/options";
import { average, inRange, ratio, seriesPoints, toLocalDay, topRows } from "../aggregate";
import { timestampBounds } from "../range";
import type { AnalyticsSource } from "../types";

export const ROW_CAP = 10_000;

export const tasksSource: AnalyticsSource = {
  id: "tasks",
  title: "Tasks",
  description: "Throughput, delivery and workload.",
  icon: CircleCheckBig,
  async load(ctx, range) {
    const { supabase, workspaceId } = ctx;
    const span = timestampBounds(range.previous.from, range.to);
    const today = format(new Date(), "yyyy-MM-dd");

    const [created, completed, open, members] = await Promise.all([
      supabase
        .from("tasks")
        .select("created_at")
        .eq("workspace_id", workspaceId)
        .gte("created_at", span.gte)
        .lt("created_at", span.lt)
        .limit(ROW_CAP),
      supabase
        .from("tasks")
        .select("created_at, completed_at, due_date, assignee_id")
        .eq("workspace_id", workspaceId)
        .eq("status", "done")
        .gte("completed_at", span.gte)
        .lt("completed_at", span.lt)
        .limit(ROW_CAP),
      supabase
        .from("tasks")
        .select("priority, due_date")
        .eq("workspace_id", workspaceId)
        .in("status", ["todo", "in_progress", "in_review"])
        .limit(ROW_CAP),
      getMembers(ctx),
    ]);
    for (const r of [created, completed, open]) if (r.error) throw new Error(`Task analytics: ${r.error.message}`);

    const createdRows = created.data ?? [];
    const doneRows = completed.data ?? [];
    const openRows = open.data ?? [];
    const cur = (at: string | null) => inRange(at, range);
    const prev = (at: string | null) => inRange(at, range.previous);

    const doneNow = doneRows.filter((t) => cur(t.completed_at));
    const donePrev = doneRows.filter((t) => prev(t.completed_at));

    const onTime = (rows: typeof doneRows) => {
      const due = rows.filter((t) => t.due_date && t.completed_at);
      return ratio(due.filter((t) => toLocalDay(t.completed_at!) <= t.due_date!).length, due.length);
    };
    const cycle = (rows: typeof doneRows) =>
      average(rows.filter((t) => t.completed_at).map((t) => Math.max(0, differenceInCalendarDays(new Date(t.completed_at!), new Date(t.created_at)))));

    const names = new Map(members.map((m) => [m.user_id, memberName(m)]));
    const byAssignee = new Map<string, number>();
    for (const t of doneNow) {
      const key = t.assignee_id ?? "";
      byAssignee.set(key, (byAssignee.get(key) ?? 0) + 1);
    }

    const overdue = openRows.filter((t) => t.due_date && t.due_date < today).length;

    return {
      truncated: [createdRows, doneRows, openRows].some((r) => r.length >= ROW_CAP),
      metrics: [
        {
          id: "completed",
          label: "Tasks completed",
          value: doneNow.length,
          previous: donePrev.length,
          format: "number",
          better: "up",
          href: "/tasks",
        },
        {
          id: "created",
          label: "Tasks created",
          value: createdRows.filter((t) => cur(t.created_at)).length,
          previous: createdRows.filter((t) => prev(t.created_at)).length,
          format: "number",
        },
        {
          id: "on_time",
          label: "Completed on time",
          value: onTime(doneNow),
          previous: onTime(donePrev),
          format: "percent",
          better: "up",
          hint: "Of completed tasks that had a due date",
        },
        {
          id: "cycle",
          label: "Avg. time to complete",
          value: cycle(doneNow),
          previous: cycle(donePrev),
          format: "days",
          better: "down",
          hint: "From creation to done",
        },
        {
          id: "overdue",
          label: "Overdue right now",
          value: overdue,
          format: "number",
          hint: `${openRows.length} open in total`,
          href: "/tasks",
        },
      ],
      charts: [
        {
          kind: "timeseries",
          id: "tasks-flow",
          title: "Created vs. completed",
          description: "Is the backlog growing or shrinking?",
          format: "number",
          mark: "bar",
          bucket: range.bucket,
          series: [
            { key: "completed", label: "Completed" },
            { key: "created", label: "Created" },
          ],
          points: seriesPoints(range, {
            completed: doneNow.map((t) => ({ at: t.completed_at })),
            created: createdRows.filter((t) => cur(t.created_at)).map((t) => ({ at: t.created_at })),
          }),
        },
        {
          kind: "category",
          id: "tasks-by-assignee",
          title: "Completed by person",
          format: "number",
          rows: topRows(
            [...byAssignee].map(([id, value]) => ({ label: id ? (names.get(id) ?? "Former member") : "Unassigned", value })),
            8,
          ),
          emptyText: "No tasks completed in this period.",
        },
        {
          kind: "category",
          id: "open-by-priority",
          title: "Open tasks by priority",
          description: "Current workload, not limited to the period.",
          format: "number",
          rows: [...PRIORITY.options].reverse().map((p) => ({
            label: p.label,
            value: openRows.filter((t) => t.priority === p.value).length,
            href: "/tasks",
          })),
          emptyText: "No open tasks.",
        },
      ],
    };
  },
};
