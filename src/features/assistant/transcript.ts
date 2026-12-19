/**
 * Pure helpers that turn stored Claude API messages into what the chat UI
 * shows, and keep replayed history valid. No I/O, so they are unit tested.
 */
import type Anthropic from "@anthropic-ai/sdk";

type Block = Anthropic.Beta.BetaContentBlockParam;

/** Longest question accepted, in characters (checked in the browser and on the server). */
export const MAX_QUESTION_LENGTH = 4000;

export interface StoredMessage {
  id: string;
  role: "user" | "assistant";
  content: Block[];
  created_at: string;
}

export type ChatPart =
  | { type: "text"; text: string }
  | {
      type: "tool";
      id: string;
      name: string;
      label: string;
      status: "running" | "done" | "error";
      summary?: string;
      href?: string;
    };

export interface ChatItem {
  id: string;
  role: "user" | "assistant";
  parts: ChatPart[];
}

/** Events streamed from POST /api/assistant/chat as newline-delimited JSON. */
export type AssistantEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; label: string; status: "running" | "done" | "error"; summary?: string; href?: string }
  | { type: "notice"; text: string }
  /** A new model round trip starts. */
  | { type: "step" }
  /** The current round trip is re-issued: discard what it streamed so far. */
  | { type: "retry" }
  | { type: "done" }
  | { type: "error"; message: string };

function isToolResultOnly(content: Block[]) {
  return content.length > 0 && content.every((b) => b.type === "tool_result");
}

function parseResult(block: Anthropic.Beta.BetaToolResultBlockParam): { summary?: string; href?: string } {
  const raw = typeof block.content === "string" ? block.content : block.content?.find((c) => c.type === "text")?.text;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { summary?: unknown; href?: unknown };
    return {
      summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
      href: typeof parsed.href === "string" && parsed.href.startsWith("/") ? parsed.href : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Group API messages into chat bubbles: one per user question, one per
 * assistant answer (an answer can span several API messages around tool
 * calls). Thinking and other internal blocks are not shown.
 */
export function toChatItems(messages: StoredMessage[], labelFor: (tool: string) => string): ChatItem[] {
  const items: ChatItem[] = [];
  const toolParts = new Map<string, Extract<ChatPart, { type: "tool" }>>();

  for (const m of messages) {
    if (m.role === "user" && isToolResultOnly(m.content)) {
      for (const b of m.content) {
        if (b.type !== "tool_result") continue;
        const part = toolParts.get(b.tool_use_id);
        if (part) Object.assign(part, { status: b.is_error ? "error" : "done" }, parseResult(b));
      }
      continue;
    }

    if (m.role === "user") {
      const text = m.content
        .filter((b): b is Anthropic.Beta.BetaTextBlockParam => b.type === "text")
        .map((b) => b.text)
        .join("\n");
      items.push({ id: m.id, role: "user", parts: [{ type: "text", text }] });
      continue;
    }

    let current = items.at(-1);
    if (!current || current.role !== "assistant") {
      current = { id: m.id, role: "assistant", parts: [] };
      items.push(current);
    }
    for (const b of m.content) {
      if (b.type === "text" && b.text.trim()) {
        current.parts.push({ type: "text", text: b.text });
      } else if (b.type === "tool_use") {
        const part: Extract<ChatPart, { type: "tool" }> = {
          type: "tool",
          id: b.id,
          name: b.name,
          label: labelFor(b.name),
          // A call with no stored result was interrupted.
          status: "error",
          summary: "Interrupted",
        };
        toolParts.set(b.id, part);
        current.parts.push(part);
      }
    }
  }
  return items;
}

/**
 * Prepare an assistant turn for storage and replay. After a mid-output
 * refusal fallback, thinking and tool_use blocks before the last `fallback`
 * block must not be echoed back; the fallback block itself stays in place.
 */
export function replayableContent(content: Block[]): Block[] {
  const lastFallback = content.findLastIndex((b) => b.type === "fallback");
  if (lastFallback < 0) return content;
  const dropBefore = new Set(["thinking", "redacted_thinking", "tool_use", "server_tool_use"]);
  return content.filter((b, i) => i >= lastFallback || !dropBefore.has(b.type));
}

/**
 * Make stored history safe to send. A request cut off between saving Claude's
 * tool calls and their results leaves tool_use blocks with no answer, which
 * the API rejects. Those blocks are removed (the same way on every request,
 * so the replayed prefix stays stable).
 */
export function repairHistory<T extends { role: "user" | "assistant"; content: Block[] }>(messages: T[]): T[] {
  const out: T[] = [];
  messages.forEach((m, i) => {
    if (m.role !== "assistant" || !m.content.some((b) => b.type === "tool_use")) {
      out.push(m);
      return;
    }
    const next = messages[i + 1];
    const answered = new Set(
      next?.role === "user"
        ? next.content.flatMap((b) => (b.type === "tool_result" ? [b.tool_use_id] : []))
        : [],
    );
    const content = m.content.filter((b) => b.type !== "tool_use" || answered.has(b.id));
    if (content.some((b) => b.type === "text" || b.type === "tool_use")) out.push({ ...m, content });
  });
  return out;
}

/** First line of the question, trimmed to a sidebar-friendly title. */
export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0]!.replace(/\s+/g, " ");
  return line.length > 80 ? `${line.slice(0, 77).trimEnd()}…` : line || "New conversation";
}
