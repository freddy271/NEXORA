import "server-only";

import { Handshake } from "lucide-react";

import { listDealStages } from "../../crm/queries";
import { LIFECYCLE_STAGE } from "../../shared/options";
import { average, inRange, ratio, seriesPoints, sum } from "../aggregate";
import { timestampBounds } from "../range";
import type { AnalyticsSource } from "../types";
import { ROW_CAP } from "./tasks";

/** Single currency for now (USD), like the dashboard's pipeline totals. */
export const salesSource: AnalyticsSource = {
  id: "sales",
  title: "Sales",
  description: "Revenue won, win rate and new business from the CRM.",
  icon: Handshake,
  feature: "crm",
  async load(ctx, range) {
    const { supabase, workspaceId } = ctx;
    const span = timestampBounds(range.previous.from, range.to);

    const [stages, closed, createdDeals, openDeals, contacts] = await Promise.all([
      listDealStages(ctx),
      supabase
        .from("deals")
        .select("stage_id, value, closed_at")
        .eq("workspace_id", workspaceId)
        .gte("closed_at", span.gte)
        .lt("closed_at", span.lt)
        .limit(ROW_CAP),
      supabase
        .from("deals")
        .select("value, created_at")
        .eq("workspace_id", workspaceId)
        .gte("created_at", span.gte)
        .lt("created_at", span.lt)
        .limit(ROW_CAP),
      supabase.from("deals").select("stage_id, value").eq("workspace_id", workspaceId).is("closed_at", null).limit(ROW_CAP),
      supabase
        .from("contacts")
        .select("created_at, lifecycle_stage")
        .eq("workspace_id", workspaceId)
        .gte("created_at", span.gte)
        .lt("created_at", span.lt)
        .limit(ROW_CAP),
    ]);
    for (const r of [closed, createdDeals, openDeals, contacts]) if (r.error) throw new Error(`Sales analytics: ${r.error.message}`);

    const stageById = new Map(stages.map((s) => [s.id, s]));
    const closedRows = (closed.data ?? []).map((d) => ({ ...d, value: Number(d.value) }));
    const won = (r: { from: string; to: string }) => closedRows.filter((d) => stageById.get(d.stage_id)?.is_won && inRange(d.closed_at, r));
    const lost = (r: { from: string; to: string }) => closedRows.filter((d) => stageById.get(d.stage_id)?.is_lost && inRange(d.closed_at, r));
    const winRate = (r: { from: string; to: string }) => ratio(won(r).length, won(r).length + lost(r).length);

    const created = (createdDeals.data ?? []).map((d) => ({ ...d, value: Number(d.value) }));
    const newPipeline = (r: { from: string; to: string }) => sum(created.filter((d) => inRange(d.created_at, r)).map((d) => d.value));
    const contactRows = contacts.data ?? [];
    const wonNow = won(range);

    const openByStage = new Map<string, number>();
    for (const d of openDeals.data ?? []) openByStage.set(d.stage_id, (openByStage.get(d.stage_id) ?? 0) + Number(d.value));

    return {
      truncated: [closedRows, created, openDeals.data ?? [], contactRows].some((r) => r.length >= ROW_CAP),
      metrics: [
        {
          id: "won_value",
          label: "Revenue won",
          value: sum(wonNow.map((d) => d.value)),
          previous: sum(won(range.previous).map((d) => d.value)),
          format: "currency",
          better: "up",
          hint: `${wonNow.length} ${wonNow.length === 1 ? "deal" : "deals"} won`,
          href: "/crm?tab=pipeline",
        },
        {
          id: "win_rate",
          label: "Win rate",
          value: winRate(range),
          previous: winRate(range.previous),
          format: "percent",
          better: "up",
          hint: "Won out of deals closed in the period",
        },
        {
          id: "avg_deal",
          label: "Avg. won deal",
          value: average(wonNow.map((d) => d.value)),
          previous: average(won(range.previous).map((d) => d.value)),
          format: "currency",
          better: "up",
        },
        {
          id: "new_pipeline",
          label: "New pipeline",
          value: newPipeline(range),
          previous: newPipeline(range.previous),
          format: "currency",
          better: "up",
          hint: "Value of deals created",
        },
        {
          id: "new_contacts",
          label: "New contacts",
          value: contactRows.filter((c) => inRange(c.created_at, range)).length,
          previous: contactRows.filter((c) => inRange(c.created_at, range.previous)).length,
          format: "number",
          better: "up",
          href: "/crm",
        },
      ],
      charts: [
        {
          kind: "timeseries",
          id: "revenue-won",
          title: "Revenue won",
          description: "Deal value by the date it moved to a won stage.",
          format: "currency",
          mark: "bar",
          bucket: range.bucket,
          series: [{ key: "won", label: "Revenue won" }],
          points: seriesPoints(range, { won: wonNow.map((d) => ({ at: d.closed_at, value: d.value })) }),
        },
        {
          kind: "category",
          id: "pipeline-by-stage",
          title: "Open pipeline by stage",
          description: "Right now, not limited to the period.",
          format: "currency",
          rows: stages
            .filter((s) => !s.is_won && !s.is_lost)
            .map((s) => ({ label: s.name, value: openByStage.get(s.id) ?? 0, href: "/crm?tab=pipeline" })),
          emptyText: "No open deals.",
        },
        {
          kind: "category",
          id: "new-contacts-by-stage",
          title: "New contacts by stage",
          description: "Contacts added in the period, by where they are now.",
          format: "number",
          rows: LIFECYCLE_STAGE.options.map((s) => ({
            label: s.label,
            value: contactRows.filter((c) => inRange(c.created_at, range) && c.lifecycle_stage === s.value).length,
          })),
          emptyText: "No new contacts in this period.",
        },
      ],
    };
  },
};
