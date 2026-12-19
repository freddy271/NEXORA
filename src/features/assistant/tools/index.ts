import "server-only";

import type Anthropic from "@anthropic-ai/sdk";

import { hasFeature } from "@/lib/billing/entitlements";
import type { PlanId } from "@/lib/billing/plans";

import { crmTools } from "./crm";
import { toApiTool, ToolError, type AssistantTool, type ToolContext, type ToolOutput } from "./define";
import { projectTools } from "./projects";
import { taskTools } from "./tasks";
import { workspaceTools } from "./workspace";

/**
 * Every tool the assistant can use, grouped by module. To give the assistant
 * access to a new module (finance, inventory, documents...), add a file next
 * to this one that exports an array of defineTool() tools, set `feature` when
 * the module is a paid feature, and spread it in here. Tools must query
 * through ctx.supabase (the user's RLS session) and scope by ctx.workspaceId.
 */
const ALL_TOOLS: AssistantTool[] = [
  ...workspaceTools,
  ...taskTools,
  ...projectTools,
  ...crmTools,
] as AssistantTool[];

/** The tools this user may use: plan features and write access filter the list. */
export function availableTools(plan: PlanId, canWrite: boolean): AssistantTool[] {
  return ALL_TOOLS.filter(
    (t) => (!t.feature || hasFeature(plan, t.feature)) && (t.kind === "read" || canWrite),
  );
}

export function apiTools(tools: AssistantTool[]): Anthropic.Beta.BetaTool[] {
  return tools.map(toApiTool);
}

export function toolLabel(name: string): string {
  return ALL_TOOLS.find((t) => t.name === name)?.label ?? "Working";
}

/** The JSON the model receives and the UI reads back from history. */
export type ToolResultPayload =
  | ({ ok: true } & Omit<ToolOutput, "data"> & { data: unknown })
  | { ok: false; summary: string; error: string };

/**
 * Validate and run one tool call. Never throws: failures become an error
 * result the model can read and recover from.
 */
export async function runTool(
  tools: AssistantTool[],
  ctx: ToolContext,
  name: string,
  rawInput: unknown,
): Promise<ToolResultPayload> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { ok: false, summary: "Unknown action", error: `Tool ${name} is not available.` };

  const parsed = tool.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      summary: `${tool.label} failed`,
      error: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}. Received: ${JSON.stringify(rawInput)}`,
    };
  }

  try {
    const out = await tool.run(ctx, parsed.data);
    return { ok: true, ...out };
  } catch (error) {
    if (error instanceof ToolError) return { ok: false, summary: `${tool.label} failed`, error: error.message };
    console.error(`[assistant] tool ${name} failed`, error);
    return { ok: false, summary: `${tool.label} failed`, error: "Unexpected error while reading workspace data." };
  }
}

export type { AssistantTool, ToolContext } from "./define";
