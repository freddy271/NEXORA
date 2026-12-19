import "server-only";

import { ApiError, FinishReason, GoogleGenAI, type Content, type FunctionCall, type Part } from "@google/genai";

import { GEMINI_MODEL, MAX_STEPS } from "../config";
import {
  geminiToChatItems,
  mergeStreamedParts,
  repairGeminiHistory,
  type StoredGeminiMessage,
} from "../gemini-transcript";
import { SYSTEM_PROMPT } from "../prompt";
import { runTool } from "../tools";
import { toJsonSchema } from "../tools/define";
import type { AssistantEvent } from "../transcript";
import type { AssistantProvider, ProviderMessage, RunOptions } from "./types";

let client: GoogleGenAI | null = null;

/** Server-only Gemini client. The API key never leaves the server. */
function getGemini() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
  // Two attempts: the free tier answers 429 quickly, and a long retry wait
  // would leave the user staring at a spinner.
  client ??= new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { retryOptions: { attempts: 2 } },
  });
  return client;
}

const toContents = (messages: ProviderMessage[]): Content[] =>
  messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: m.content as Part[],
  }));

/**
 * Same loop as the Claude provider: stream a reply, run the tools Gemini asks
 * for with the user's own RLS session, send the results back, and repeat
 * until it answers or MAX_STEPS is reached. Each reply's parts are stored
 * unchanged (thought signatures included), as Gemini requires on replay.
 */
async function* runGemini(opts: RunOptions): AsyncGenerator<AssistantEvent> {
  const { ctx, tools, signal, usage } = opts;
  const ai = getGemini();
  const contents = toContents(opts.messages);
  const config = {
    systemInstruction: `${SYSTEM_PROMPT}\n\n${opts.context}`,
    tools: [
      {
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parametersJsonSchema: toJsonSchema(t),
        })),
      },
    ],
    abortSignal: signal,
  };
  const labelFor = (name: string) => tools.find((t) => t.name === name)?.label ?? "Working";
  let retries = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    yield { type: "step" };
    const parts: Part[] = [];
    let finishReason: FinishReason | undefined;
    let blocked = false;
    let lastUsage:
      | {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          thoughtsTokenCount?: number;
        }
      | undefined;
    try {
      const stream = await ai.models.generateContentStream({
        model: GEMINI_MODEL,
        contents,
        config,
      });
      for await (const chunk of stream) {
        if (chunk.promptFeedback?.blockReason) blocked = true;
        const candidate = chunk.candidates?.[0];
        if (candidate?.finishReason) finishReason = candidate.finishReason;
        for (const part of candidate?.content?.parts ?? []) {
          parts.push(part);
          if (part.text && !part.thought) yield { type: "text", text: part.text };
          if (part.functionCall) {
            const index = parts.filter((p) => p.functionCall).length - 1;
            yield {
              type: "tool",
              id: callId(part.functionCall, step, index),
              name: part.functionCall.name ?? "",
              label: labelFor(part.functionCall.name ?? ""),
              status: "running",
            };
          }
        }
        // Chunks carry running totals; keep the latest for this step.
        if (chunk.usageMetadata) lastUsage = chunk.usageMetadata;
      }
      retries = 0;
    } catch (error) {
      // API errors (key, quota, abort) are not retried here.
      if (error instanceof ApiError || signal.aborted || retries >= 2) throw error;
      retries += 1;
      console.warn("[assistant] re-issuing Gemini step after stream error", error);
      yield { type: "retry" };
      step -= 1;
      continue;
    } finally {
      if (lastUsage) {
        usage.inputTokens += lastUsage.promptTokenCount ?? 0;
        usage.outputTokens += (lastUsage.candidatesTokenCount ?? 0) + (lastUsage.thoughtsTokenCount ?? 0);
      }
    }

    const content = mergeStreamedParts(parts);
    const calls = content.flatMap((p) => (p.functionCall ? [p.functionCall] : []));

    if (blocked || finishReason === FinishReason.SAFETY || finishReason === FinishReason.PROHIBITED_CONTENT) {
      yield { type: "notice", text: "I can't help with that request." };
      return;
    }

    if (!calls.length || finishReason === FinishReason.MAX_TOKENS) {
      // A function call cut off at the token limit is never run.
      const finalContent = finishReason === FinishReason.MAX_TOKENS ? content.filter((p) => !p.functionCall) : content;
      if (finalContent.some((p) => p.text?.trim())) await opts.persist([{ role: "assistant", content: finalContent }]);
      if (finishReason === FinishReason.MAX_TOKENS)
        yield {
          type: "notice",
          text: "The reply was cut off because it got too long.",
        };
      return;
    }

    const results = await Promise.all(
      calls.map(async (call, i) => ({
        call,
        id: callId(call, step, i),
        result: await runTool(tools, ctx, call.name ?? "", call.args ?? {}),
      })),
    );
    for (const { call, id, result } of results) {
      yield {
        type: "tool",
        id,
        name: call.name ?? "",
        label: labelFor(call.name ?? ""),
        status: result.ok ? "done" : "error",
        summary: result.summary,
        href: result.ok ? result.href : undefined,
      };
    }

    // All responses go back together, in call order, in one user turn.
    const responses: Part[] = results.map(({ call, result }) => ({
      functionResponse: {
        ...(call.id ? { id: call.id } : {}),
        name: call.name,
        response: result as unknown as Record<string, unknown>,
      },
    }));
    await opts.persist([
      { role: "assistant", content },
      { role: "user", content: responses },
    ]);
    contents.push({ role: "model", parts: content }, { role: "user", parts: responses });
  }

  yield {
    type: "notice",
    text: "I stopped after several steps without finishing. Try a more specific question.",
  };
}

function callId(call: FunctionCall, step: number, index: number) {
  return call.id ?? `gemini-${step}-${index}`;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return "The free AI limit was reached. Wait a minute and try again. If it keeps happening, today's free quota is used up and resets at midnight Pacific time.";
    }
    if (error.status === 401 || error.status === 403 || (error.status === 400 && /api key/i.test(error.message))) {
      return "The assistant's API key was rejected. Ask the person who runs Nexora to check GEMINI_API_KEY.";
    }
    if (error.status === 404)
      return "The AI model isn't available. Ask the person who runs Nexora to check GEMINI_MODEL.";
    if (error.status >= 500) return "The AI service is temporarily unavailable. Please try again.";
    if (error.status === 400) return "The assistant couldn't process this conversation. Start a new one and try again.";
  }
  return "Something went wrong while answering. Please try again.";
}

export const geminiProvider: AssistantProvider = {
  id: "gemini",
  label: "Gemini",
  model: GEMINI_MODEL,
  isConfigured: () => Boolean(process.env.GEMINI_API_KEY),
  question: (text) => ({ role: "user", content: [{ text }] }),
  repairHistory: (messages) =>
    repairGeminiHistory(messages as { role: "user" | "assistant"; content: Part[] }[]).map((c) => ({
      role: c.role === "model" ? "assistant" : "user",
      content: c.parts ?? [],
    })),
  toChatItems: (messages, labelFor) => geminiToChatItems(messages as unknown as StoredGeminiMessage[], labelFor),
  run: runGemini,
  errorMessage,
  isAbort: (error) => error instanceof Error && (error.name === "AbortError" || /aborted/i.test(error.message)),
};
