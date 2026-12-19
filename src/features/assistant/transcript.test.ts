import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";

import { repairHistory, replayableContent, titleFrom, toChatItems, type StoredMessage } from "./transcript";

type Block = Anthropic.Beta.BetaContentBlockParam;
const label = (name: string) => `Label ${name}`;
let n = 0;
const msg = (role: "user" | "assistant", content: Block[]): StoredMessage => ({
  id: `m${++n}`,
  role,
  content,
  created_at: "2026-12-19T00:00:00Z",
});

describe("toChatItems", () => {
  it("merges an answer that spans tool calls into one assistant item", () => {
    const items = toChatItems(
      [
        msg("user", [{ type: "text", text: "What is overdue?" }]),
        msg("assistant", [
          { type: "thinking", thinking: "", signature: "sig" },
          { type: "tool_use", id: "t1", name: "search_tasks", input: {} },
        ]),
        msg("user", [
          {
            type: "tool_result",
            tool_use_id: "t1",
            content: JSON.stringify({ ok: true, summary: "Found 2 tasks", href: "/tasks", data: {} }),
          },
        ]),
        msg("assistant", [{ type: "text", text: "Two tasks are overdue." }]),
      ],
      label,
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ role: "user", parts: [{ type: "text", text: "What is overdue?" }] });
    expect(items[1]!.role).toBe("assistant");
    expect(items[1]!.parts).toEqual([
      { type: "tool", id: "t1", name: "search_tasks", label: "Label search_tasks", status: "done", summary: "Found 2 tasks", href: "/tasks" },
      { type: "text", text: "Two tasks are overdue." },
    ]);
  });

  it("marks failed and unanswered tool calls, and ignores off-site links", () => {
    const items = toChatItems(
      [
        msg("user", [{ type: "text", text: "Hi" }]),
        msg("assistant", [
          { type: "tool_use", id: "a", name: "create_task", input: {} },
          { type: "tool_use", id: "b", name: "search_tasks", input: {} },
        ]),
        msg("user", [
          {
            type: "tool_result",
            tool_use_id: "a",
            is_error: true,
            content: JSON.stringify({ ok: false, summary: "Creating a task failed", href: "https://evil.example" }),
          },
        ]),
      ],
      label,
    );
    const [a, b] = items[1]!.parts;
    expect(a).toMatchObject({ status: "error", summary: "Creating a task failed", href: undefined });
    expect(b).toMatchObject({ status: "error", summary: "Interrupted" });
  });
});

describe("replayableContent", () => {
  it("keeps content without a fallback unchanged", () => {
    const content: Block[] = [{ type: "text", text: "hi" }];
    expect(replayableContent(content)).toBe(content);
  });

  it("drops thinking and tool calls before the last fallback block but keeps the block", () => {
    const fallback = {
      type: "fallback",
      from: { model: "claude-opus-5-5" },
      to: { model: "claude-opus-4-8" },
    } as unknown as Block;
    const content: Block[] = [
      { type: "thinking", thinking: "", signature: "s1" },
      { type: "text", text: "Partial" },
      { type: "tool_use", id: "x", name: "search_tasks", input: {} },
      fallback,
      { type: "thinking", thinking: "", signature: "s2" },
      { type: "tool_use", id: "y", name: "search_tasks", input: {} },
    ];
    expect(replayableContent(content).map((b) => b.type)).toEqual(["text", "fallback", "thinking", "tool_use"]);
  });
});

describe("repairHistory", () => {
  it("removes tool calls that never got a result", () => {
    const history = [
      { role: "user" as const, content: [{ type: "text", text: "Q1" }] as Block[] },
      {
        role: "assistant" as const,
        content: [
          { type: "text", text: "Let me check." },
          { type: "tool_use", id: "t1", name: "search_tasks", input: {} },
        ] as Block[],
      },
      { role: "user" as const, content: [{ type: "text", text: "Q2" }] as Block[] },
    ];
    const repaired = repairHistory(history);
    expect(repaired).toHaveLength(3);
    expect(repaired[1]!.content).toEqual([{ type: "text", text: "Let me check." }]);
  });

  it("keeps answered tool calls and drops turns left empty", () => {
    const answered = [
      { role: "user" as const, content: [{ type: "text", text: "Q" }] as Block[] },
      { role: "assistant" as const, content: [{ type: "tool_use", id: "t", name: "x", input: {} }] as Block[] },
      { role: "user" as const, content: [{ type: "tool_result", tool_use_id: "t", content: "{}" }] as Block[] },
    ];
    expect(repairHistory(answered)).toEqual(answered);
    expect(repairHistory(answered.slice(0, 2))).toEqual(answered.slice(0, 1));
  });
});

describe("titleFrom", () => {
  it("uses the first line and trims long titles", () => {
    expect(titleFrom("  Show overdue tasks\nplease ")).toBe("Show overdue tasks");
    expect(titleFrom("x".repeat(100))).toHaveLength(78);
    expect(titleFrom("   ")).toBe("New conversation");
  });
});
