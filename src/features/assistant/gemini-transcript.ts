/**
 * Pure helpers for conversations stored in Gemini's format: each message's
 * content is an array of Gemini parts (text, functionCall, functionResponse,
 * thought signatures). Roles are stored as "user" / "assistant" ("model" in
 * the API). No I/O, so they are unit tested.
 */
import type { Content, Part } from "@google/genai";

import type { ChatItem, ChatPart } from "./transcript";

export interface StoredGeminiMessage {
  id: string;
  role: "user" | "assistant";
  content: Part[];
}

type ToolPart = Extract<ChatPart, { type: "tool" }>;

const isToolResults = (parts: Part[]) => parts.length > 0 && parts.some((p) => p.functionResponse);

function resultInfo(response: Record<string, unknown> | undefined) {
  const summary = typeof response?.summary === "string" ? response.summary : undefined;
  const href =
    typeof response?.href === "string" && response.href.startsWith("/") && !response.href.startsWith("//")
      ? response.href
      : undefined;
  return { ok: response?.ok !== false, summary, href };
}

/** Stored history as chat bubbles; thoughts are never shown. */
export function geminiToChatItems(messages: StoredGeminiMessage[], labelFor: (tool: string) => string): ChatItem[] {
  const items: ChatItem[] = [];
  let pendingCalls: ToolPart[] = [];

  messages.forEach((m) => {
    if (m.role === "user" && isToolResults(m.content)) {
      const responses = m.content.filter((p) => p.functionResponse);
      responses.forEach((p, i) => {
        const r = p.functionResponse!;
        const part = (r.id && pendingCalls.find((c) => c.id === r.id)) || pendingCalls[i];
        if (!part) return;
        const info = resultInfo(r.response);
        Object.assign(part, {
          status: info.ok ? "done" : "error",
          summary: info.summary,
          href: info.ok ? info.href : undefined,
        });
      });
      pendingCalls = [];
      // A question can share the message with tool results after an interrupted turn.
      const text = m.content
        .map((p) => (p.text && !p.thought ? p.text : ""))
        .join("")
        .trim();
      if (text) items.push({ id: m.id, role: "user", parts: [{ type: "text", text }] });
      return;
    }

    if (m.role === "user") {
      pendingCalls = [];
      const text = m.content.map((p) => (p.text && !p.thought ? p.text : "")).join("");
      items.push({ id: m.id, role: "user", parts: [{ type: "text", text }] });
      return;
    }

    let current = items.at(-1);
    if (!current || current.role !== "assistant") {
      current = { id: m.id, role: "assistant", parts: [] };
      items.push(current);
    }
    pendingCalls = [];
    m.content.forEach((p, i) => {
      if (p.thought) return;
      if (p.functionCall) {
        const part: ToolPart = {
          type: "tool",
          id: p.functionCall.id ?? `${m.id}:${i}`,
          name: p.functionCall.name ?? "unknown",
          label: labelFor(p.functionCall.name ?? ""),
          status: "error",
          summary: "Interrupted",
        };
        pendingCalls.push(part);
        current!.parts.push(part);
      } else if (p.text?.trim()) {
        const last = current!.parts.at(-1);
        if (last?.type === "text") last.text += p.text;
        else current!.parts.push({ type: "text", text: p.text });
      }
    });
  });
  return items;
}

/**
 * Join a streamed reply's chunks into the parts to store. Adjacent plain text
 * parts are merged; any part with a function call or thought signature is
 * kept exactly as received, in order, as the API requires.
 */
export function mergeStreamedParts(parts: Part[]): Part[] {
  const out: Part[] = [];
  const plain = (p: Part) => Object.keys(p).every((k) => k === "text" || k === "thought") && typeof p.text === "string";
  for (const p of parts) {
    const last = out.at(-1);
    if (last && plain(last) && plain(p) && Boolean(last.thought) === Boolean(p.thought)) {
      out[out.length - 1] = {
        ...last,
        text: (last.text ?? "") + (p.text ?? ""),
      };
    } else {
      out.push(p);
    }
  }
  return out;
}

/**
 * Make stored history safe to send: remove function calls that never got
 * responses (a cut-off request), drop messages left empty, and join
 * consecutive messages from the same side (e.g. a question sent after an
 * interrupted answer). The result is the same on every request.
 */
export function repairGeminiHistory(messages: { role: "user" | "assistant"; content: Part[] }[]): Content[] {
  const cleaned: Content[] = [];
  messages.forEach((m, i) => {
    let parts = m.content;
    if (m.role === "assistant" && parts.some((p) => p.functionCall)) {
      const next = messages[i + 1];
      const answered = next?.role === "user" && next.content.some((p) => p.functionResponse);
      if (!answered) parts = parts.filter((p) => !p.functionCall);
    }
    if (!parts.some((p) => p.text?.trim() || p.functionCall || p.functionResponse)) return;
    const role = m.role === "assistant" ? "model" : "user";
    const last = cleaned.at(-1);
    if (last && last.role === role) last.parts = [...(last.parts ?? []), ...parts];
    else cleaned.push({ role, parts: [...parts] });
  });
  return cleaned;
}
