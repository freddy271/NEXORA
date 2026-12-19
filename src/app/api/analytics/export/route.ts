import { type NextRequest } from "next/server";

import { loadAnalytics } from "@/features/analytics/queries";
import { parseRange } from "@/features/analytics/range";
import { getModuleContext } from "@/features/shared/context";
import { getCurrentUser } from "@/lib/auth";
import { billingErrorResponse, requireFeature } from "@/lib/billing/server";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formulas, then quote.
  const safe = /^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * GET ?range=…&from=…&to=… → CSV of every metric and chart on the Analytics
 * page for that range. Business plan and above (advancedAnalytics).
 */
export async function GET(request: NextRequest) {
  if (!(await getCurrentUser())) return Response.json({ error: "Sign in to export analytics." }, { status: 401 });

  let billing;
  try {
    billing = await requireFeature("advancedAnalytics");
  } catch (error) {
    const response = billingErrorResponse(error);
    if (response) return response;
    throw error;
  }

  const sp = request.nextUrl.searchParams;
  const { range } = parseRange(
    { range: sp.get("range") ?? undefined, from: sp.get("from") ?? undefined, to: sp.get("to") ?? undefined },
    { advanced: true },
  );
  const sections = await loadAnalytics(await getModuleContext(), range, billing.plan);

  const rows: unknown[][] = [["section", "type", "name", "period_or_label", "series", "value", "previous_period_value"]];
  for (const s of sections) {
    if (s.status !== "ready") continue;
    for (const m of s.data.metrics) rows.push([s.title, "metric", m.label, `${range.from} to ${range.to}`, "", m.value, m.previous ?? ""]);
    for (const c of s.data.charts) {
      if (c.kind === "timeseries") {
        for (const p of c.points) for (const se of c.series) rows.push([s.title, `chart (${c.bucket})`, c.title, p.bucket, se.label, p[se.key], ""]);
      } else {
        for (const r of c.rows) rows.push([s.title, "chart", c.title, r.label, "", r.value, ""]);
      }
    }
  }

  const body = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexora-analytics-${range.from}-to-${range.to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
