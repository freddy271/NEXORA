import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import type { Feature } from "@/lib/billing/plans";

import type { ModuleContext } from "../../shared/context";
import type { Member } from "../../shared/types";

/** Everything a tool needs to run on behalf of the signed-in user. */
export interface ToolContext extends ModuleContext {
  /** RLS-enforced client and workspace come from ModuleContext. */
  members: Member[];
  canWrite: boolean;
  /** The user's local date (yyyy-MM-dd), for "today", "overdue" and "this week". */
  today: string;
}

/** What a tool hands back: a short line for the UI plus data for the model. */
export interface ToolOutput {
  /** One short sentence shown in the chat, e.g. "Found 4 overdue tasks". */
  summary: string;
  /** In-app link to the record the tool touched, when there is one. */
  href?: string;
  /** JSON-serializable data the model reads. Keep it compact. */
  data: unknown;
}

export class ToolError extends Error {}

export interface AssistantTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  /** Present-tense label shown while the tool runs, e.g. "Searching tasks". */
  label: string;
  description: string;
  input: S;
  /** "write" tools change data and are hidden from read-only members. */
  kind: "read" | "write";
  /** Plan feature the tool's data belongs to (in addition to aiAssistant). */
  feature?: Feature;
  run(ctx: ToolContext, input: z.output<S>): Promise<ToolOutput>;
}

/** Identity helper that keeps the input type linked to run(). */
export function defineTool<S extends z.ZodObject>(tool: AssistantTool<S>): AssistantTool<S> {
  return tool;
}

/** Strip keys that only cost tokens (regex patterns, $schema) from a JSON schema. */
function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === "$schema" || k === "pattern") continue;
      out[k] = compact(v);
    }
    return out;
  }
  return value;
}

/** The tool's input as a plain JSON schema (object), shared by every AI provider. */
export function toJsonSchema(tool: AssistantTool): Record<string, unknown> {
  const schema = compact(z.toJSONSchema(tool.input, { io: "input" })) as Record<string, unknown>;
  return { ...schema, type: "object" };
}

export function toApiTool(tool: AssistantTool): Anthropic.Beta.BetaTool {
  return {
    name: tool.name,
    description: tool.description,
    input_schema: toJsonSchema(tool) as Anthropic.Beta.BetaTool.InputSchema,
    // Inputs are validated with the tool's Zod schema before running.
    eager_input_streaming: true,
  };
}

// ---------------------------------------------------------------------------
// Shared input pieces
// ---------------------------------------------------------------------------

export const limitInput = (max = 50, fallback = 20) =>
  z.number().int().min(1).max(max).default(fallback).describe(`Maximum rows to return (1-${max}).`);

export const searchText = z
  .string()
  .trim()
  .max(100)
  .optional()
  .describe("Case-insensitive text to look for. Leave out to match everything.");

/**
 * Turn free text into a safe PostgREST pattern. Keeps letters, digits and a
 * few punctuation marks, so it can be used inside .or() filters without
 * quoting and never contains wildcards of its own.
 */
export function likePattern(text: string | undefined): string | null {
  const cleaned = (text ?? "")
    .replace(/[^\p{L}\p{N}\s@.'+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned ? `*${cleaned}*` : null;
}

export function memberName(members: Member[], id: string | null | undefined): string | null {
  if (!id) return null;
  const m = members.find((x) => x.user_id === id);
  return m ? (m.full_name ?? "Unnamed member") : null;
}

/** Resolve "me", "unassigned" or a member id to a user id (null = unassigned). */
export function resolveAssignee(ctx: ToolContext, value: string): string | null {
  if (value === "unassigned") return null;
  if (value === "me") return ctx.userId;
  if (!ctx.members.some((m) => m.user_id === value)) {
    throw new ToolError("That person is not a member of this workspace. Use list_team_members to find member ids.");
  }
  return value;
}

export function truncate(text: string | null | undefined, max = 280): string | null {
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function throwOnError<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) {
    console.error(`[assistant] ${what}:`, res.error.message);
    throw new ToolError(`Could not load ${what}.`);
  }
  return res.data;
}
