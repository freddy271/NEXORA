import "server-only";

import { hasFeature } from "@/lib/billing/entitlements";
import type { PlanId } from "@/lib/billing/plans";

import type { ModuleContext } from "../shared/context";
import type { DateRange } from "./range";
import { SOURCES } from "./sources";
import type { AnalyticsSource, Section } from "./types";

export async function loadSection(ctx: ModuleContext, source: AnalyticsSource, range: DateRange, plan: PlanId): Promise<Section> {
  const base = { id: source.id, title: source.title, description: source.description };
  if (source.feature && !hasFeature(plan, source.feature)) return { ...base, status: "locked", feature: source.feature };
  try {
    return { ...base, status: "ready", data: await source.load(ctx, range) };
  } catch (error) {
    console.error(`[analytics] ${source.id}:`, error);
    return { ...base, status: "error" };
  }
}

/** Every section for the range. A failing source doesn't take down the page. */
export function loadAnalytics(ctx: ModuleContext, range: DateRange, plan: PlanId): Promise<Section[]> {
  return Promise.all(SOURCES.map((s) => loadSection(ctx, s, range, plan)));
}
