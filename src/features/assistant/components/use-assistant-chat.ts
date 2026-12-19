"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AssistantEvent, ChatItem, ChatPart } from "../transcript";

export type LiveChatPart = ChatPart | { type: "notice"; text: string };
export interface LiveChatItem extends Omit<ChatItem, "parts"> {
  parts: LiveChatPart[];
  pending?: boolean;
}

let localId = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now()}-${++localId}`;

function applyEvent(item: LiveChatItem, event: AssistantEvent, stepStart: { current: number }): LiveChatItem {
  const parts = [...item.parts];
  switch (event.type) {
    case "step":
      stepStart.current = parts.length;
      return item;
    case "retry":
      return { ...item, parts: parts.slice(0, stepStart.current) };
    case "text": {
      const last = parts.at(-1);
      if (last?.type === "text") parts[parts.length - 1] = { ...last, text: last.text + event.text };
      else parts.push({ type: "text", text: event.text });
      return { ...item, parts };
    }
    case "tool": {
      const index = parts.findIndex((p) => p.type === "tool" && p.id === event.id);
      const next: LiveChatPart = { ...event, type: "tool" };
      if (index >= 0) parts[index] = { ...(parts[index] as ChatPart), ...next };
      else parts.push(next);
      return { ...item, parts };
    }
    case "notice":
      parts.push({ type: "notice", text: event.text });
      return { ...item, parts };
    default:
      return item;
  }
}

/**
 * Sends questions to /api/assistant/chat and renders the streamed reply.
 * The server stores everything; this state is only the live view.
 */
export function useAssistantChat({
  initialMessages,
  conversationId,
  onConversation,
  onFinished,
}: {
  initialMessages: ChatItem[];
  conversationId: string | null;
  onConversation: (id: string, title: string) => void;
  onFinished: () => void;
}) {
  const [items, setItems] = useState<LiveChatItem[]>(initialMessages);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conversationRef = useRef(conversationId);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const question = text.trim();
      if (!question || abortRef.current) return false;
      setError(null);

      const userItem: LiveChatItem = { id: nextId("user"), role: "user", parts: [{ type: "text", text: question }] };
      const replyId = nextId("assistant");
      setItems((prev) => [...prev, userItem, { id: replyId, role: "assistant", parts: [], pending: true }]);
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      const stepStart = { current: 0 };
      const update = (fn: (item: LiveChatItem) => LiveChatItem) =>
        setItems((prev) => prev.map((it) => (it.id === replyId ? fn(it) : it)));
      let started = false;

      try {
        const res = await fetch("/api/assistant/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: conversationRef.current ?? undefined,
            message: question,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
          signal: controller.signal,
        });

        // Signed-out requests are redirected to the login page by the proxy.
        if (res.redirected || res.status === 401) {
          throw new Error("Your session has expired. Reload the page to sign in again.");
        }
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "The assistant couldn't answer. Please try again.");
        }
        started = true;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as AssistantEvent;
            if (event.type === "conversation") {
              conversationRef.current = event.id;
              onConversation(event.id, event.title);
            } else if (event.type === "error") {
              setError(event.message);
            } else {
              update((it) => applyEvent(it, event, stepStart));
            }
          }
        }
        return true;
      } catch (err) {
        if (controller.signal.aborted) {
          update((it) => ({ ...it, parts: [...it.parts, { type: "notice", text: "Stopped." }] }));
          return true;
        }
        const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
        setError(message);
        if (!started) {
          // Nothing reached the server's history: take the question back so it can be retried.
          setItems((prev) => prev.filter((it) => it.id !== replyId && it.id !== userItem.id));
          return false;
        }
        return true;
      } finally {
        abortRef.current = null;
        setStreaming(false);
        update((it) => ({
          ...it,
          pending: false,
          // Tools still "running" when the stream ended did not finish.
          parts: it.parts.map((p) =>
            p.type === "tool" && p.status === "running" ? { ...p, status: "error", summary: "Interrupted" } : p,
          ),
        }));
        if (started) onFinished();
      }
    },
    [onConversation, onFinished],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { items, streaming, error, setError, send, stop };
}
