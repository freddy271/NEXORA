import { describe, expect, it } from "vitest";

import {
  geminiToChatItems,
  mergeStreamedParts,
  repairGeminiHistory,
  type StoredGeminiMessage,
} from "./gemini-transcript";

const label = (name: string) => `Label ${name}`;

describe("mergeStreamedParts", () => {
  it("joins plain text chunks but keeps signed and function-call parts as they are", () => {
    const merged = mergeStreamedParts([
      { text: "Hel" },
      { text: "lo" },
      { functionCall: { name: "search_tasks", args: {} }, thoughtSignature: "sig1" },
      { functionCall: { name: "search_deals", args: {} } },
      { text: "", thoughtSignature: "sig2" },
      { text: "A" },
      { text: "B" },
    ]);
    expect(merged).toEqual([
      { text: "Hello" },
      { functionCall: { name: "search_tasks", args: {} }, thoughtSignature: "sig1" },
      { functionCall: { name: "search_deals", args: {} } },
      { text: "", thoughtSignature: "sig2" },
      { text: "AB" },
    ]);
  });

  it("does not merge thoughts into the answer", () => {
    expect(mergeStreamedParts([{ text: "think", thought: true }, { text: "answer" }])).toHaveLength(2);
  });
});

describe("repairGeminiHistory", () => {
  it("maps roles and keeps a complete tool round trip", () => {
    const out = repairGeminiHistory([
      { role: "user", content: [{ text: "Q" }] },
      { role: "assistant", content: [{ functionCall: { name: "a", args: {} }, thoughtSignature: "s" }] },
      { role: "user", content: [{ functionResponse: { name: "a", response: { ok: true } } }] },
      { role: "assistant", content: [{ text: "Done" }] },
    ]);
    expect(out.map((c) => c.role)).toEqual(["user", "model", "user", "model"]);
    expect(out[1].parts?.[0].thoughtSignature).toBe("s");
  });

  it("drops calls that never got a response and joins same-side messages", () => {
    const out = repairGeminiHistory([
      { role: "user", content: [{ text: "Q1" }] },
      { role: "assistant", content: [{ text: "Let me look" }, { functionCall: { name: "a", args: {} } }] },
      { role: "user", content: [{ text: "Q2" }] },
    ]);
    expect(out).toEqual([
      { role: "user", parts: [{ text: "Q1" }] },
      { role: "model", parts: [{ text: "Let me look" }] },
      { role: "user", parts: [{ text: "Q2" }] },
    ]);

    const joined = repairGeminiHistory([
      { role: "user", content: [{ text: "Q1" }] },
      { role: "assistant", content: [{ functionCall: { name: "a", args: {} } }] },
      { role: "user", content: [{ text: "Q2" }] },
    ]);
    expect(joined).toEqual([{ role: "user", parts: [{ text: "Q1" }, { text: "Q2" }] }]);
  });
});

describe("geminiToChatItems", () => {
  it("shows text and tool chips, matching responses by id or position, and hides thoughts", () => {
    const messages: StoredGeminiMessage[] = [
      { id: "1", role: "user", content: [{ text: "What's due?" }] },
      {
        id: "2",
        role: "assistant",
        content: [
          { text: "secret", thought: true },
          { functionCall: { id: "c1", name: "search_tasks", args: {} }, thoughtSignature: "s" },
          { functionCall: { name: "search_deals", args: {} } },
        ],
      },
      {
        id: "3",
        role: "user",
        content: [
          {
            functionResponse: {
              id: "c1",
              name: "search_tasks",
              response: { ok: true, summary: "3 tasks", href: "/tasks" },
            },
          },
          { functionResponse: { name: "search_deals", response: { ok: false, summary: "Failed" } } },
        ],
      },
      { id: "4", role: "assistant", content: [{ text: "You have 3 tasks." }] },
    ];
    const items = geminiToChatItems(messages, label);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ id: "1", role: "user", parts: [{ type: "text", text: "What's due?" }] });
    expect(items[1].parts).toEqual([
      {
        type: "tool",
        id: "c1",
        name: "search_tasks",
        label: "Label search_tasks",
        status: "done",
        summary: "3 tasks",
        href: "/tasks",
      },
      {
        type: "tool",
        id: "2:2",
        name: "search_deals",
        label: "Label search_deals",
        status: "error",
        summary: "Failed",
        href: undefined,
      },
      { type: "text", text: "You have 3 tasks." },
    ]);
  });

  it("marks calls without a response as interrupted and rejects unsafe links", () => {
    const items = geminiToChatItems(
      [
        { id: "1", role: "assistant", content: [{ functionCall: { name: "a", args: {} } }] },
        { id: "2", role: "user", content: [{ text: "hello?" }] },
        { id: "3", role: "assistant", content: [{ functionCall: { name: "b", args: {} } }] },
        {
          id: "4",
          role: "user",
          content: [{ functionResponse: { name: "b", response: { ok: true, href: "//evil.com" } } }],
        },
      ],
      label,
    );
    expect(items[0].parts[0]).toMatchObject({ status: "error", summary: "Interrupted" });
    expect(items[2].parts[0]).toMatchObject({ status: "done", href: undefined });
  });
});
