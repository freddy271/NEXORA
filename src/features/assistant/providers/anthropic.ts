import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { ANTHROPIC_MODEL, MAX_STEPS } from "../config";
import { SYSTEM_PROMPT } from "../prompt";
import { apiTools, runTool } from "../tools";
import { repairHistory, replayableContent, toChatItems, type AssistantEvent, type StoredMessage } from "../transcript";
import type { AssistantProvider, ProviderMessage, RunOptions } from "./types";

type MessageParam = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlockParam;

let client: Anthropic | null = null;

/** Server-only Claude client. The API key never leaves the server. */
function getAnthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set.");
  // authToken: null so an ANTHROPIC_AUTH_TOKEN in the environment is never sent instead.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, authToken: null });
  return client;
}

/**
 * The agent loop: stream a reply, run the tools Claude asks for with the
 * user's own RLS session, feed results back, and repeat until Claude answers
 * or MAX_STEPS is reached. Yields UI events as they happen.
 */
async function* runClaude(opts: RunOptions): AsyncGenerator<AssistantEvent> {
  const { ctx, tools, signal, usage } = opts;
  const client = getAnthropic();
  const messages = [...opts.messages] as unknown as MessageParam[];
  const toolDefs = apiTools(tools);
  let retries = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    yield { type: "step" };
    let message: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream(
        {
          model: ANTHROPIC_MODEL,
          max_tokens: 32000,
          // On a safety decline the API retries on a fallback model in the same call.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          thinking: { type: "adaptive" },
          output_config: { effort: "medium" },
          // Cache tools + system + history; each tool step reuses the prefix.
          cache_control: { type: "ephemeral" },
          system: [
            { type: "text", text: SYSTEM_PROMPT },
            { type: "text", text: opts.context },
          ],
          tools: toolDefs,
          messages,
          metadata: { user_id: ctx.userId },
        },
        { signal },
      );

      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        } else if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
          const block = event.content_block;
          yield {
            type: "tool",
            id: block.id,
            name: block.name,
            label: tools.find((t) => t.name === block.name)?.label ?? "Working",
            status: "running",
          };
        }
      }
      message = await stream.finalMessage();
      retries = 0;
    } catch (error) {
      // API errors (auth, rate limit, abort) are not retried here.
      if (error instanceof Anthropic.APIError || signal.aborted || retries >= 2) throw error;
      retries += 1;
      console.warn("[assistant] re-issuing step after stream error", error);
      yield { type: "retry" };
      step -= 1;
      continue;
    }

    usage.inputTokens +=
      message.usage.input_tokens + (message.usage.cache_creation_input_tokens ?? 0) + (message.usage.cache_read_input_tokens ?? 0);
    usage.outputTokens += message.usage.output_tokens;

    const content = replayableContent(message.content as unknown as Block[]);
    const toolUses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlockParam => b.type === "tool_use");

    if (message.stop_reason === "refusal") {
      if (content.length) await opts.persist([{ role: "assistant", content }] as ProviderMessage[]);
      yield { type: "notice", text: "I can't help with that request." };
      return;
    }

    if (!toolUses.length || message.stop_reason === "max_tokens") {
      // A tool input cut off at max_tokens may parse as a valid partial object: never run it.
      const finalContent = message.stop_reason === "max_tokens" ? content.filter((b) => b.type !== "tool_use") : content;
      if (finalContent.length) await opts.persist([{ role: "assistant", content: finalContent }] as ProviderMessage[]);
      if (message.stop_reason === "max_tokens") yield { type: "notice", text: "The reply was cut off because it got too long." };
      return;
    }

    const results = await Promise.all(
      toolUses.map(async (call) => ({ call, result: await runTool(tools, ctx, call.name, call.input) })),
    );
    for (const { call, result } of results) {
      yield {
        type: "tool",
        id: call.id,
        name: call.name,
        label: tools.find((t) => t.name === call.name)?.label ?? "Working",
        status: result.ok ? "done" : "error",
        summary: result.summary,
        href: result.ok ? result.href : undefined,
      };
    }

    const toolResults: MessageParam = {
      role: "user",
      content: results.map(({ call, result }) => ({
        type: "tool_result" as const,
        tool_use_id: call.id,
        is_error: !result.ok,
        content: JSON.stringify(result),
      })),
    };
    const assistantTurn: MessageParam = { role: "assistant", content };
    await opts.persist([assistantTurn, toolResults] as ProviderMessage[]);
    messages.push(assistantTurn, toolResults);
  }

  yield {
    type: "notice",
    text: "I stopped after several steps without finishing. Try a more specific question.",
  };
}

function errorMessage(error: unknown): string {
  if (error instanceof Anthropic.RateLimitError) return "The assistant is busy right now. Please try again in a minute.";
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return "The assistant's API key was rejected. Ask the person who runs Nexora to check ANTHROPIC_API_KEY.";
  }
  if (error instanceof Anthropic.InternalServerError || error instanceof Anthropic.APIConnectionError) {
    return "The AI service is temporarily unavailable. Please try again.";
  }
  if (error instanceof Anthropic.BadRequestError) return "The assistant couldn't process this conversation. Start a new one and try again.";
  return "Something went wrong while answering. Please try again.";
}

export const anthropicProvider: AssistantProvider = {
  id: "anthropic",
  label: "Claude",
  model: ANTHROPIC_MODEL,
  isConfigured: () => Boolean(process.env.ANTHROPIC_API_KEY),
  question: (text) => ({ role: "user", content: [{ type: "text", text }] }),
  repairHistory: (messages) => repairHistory(messages as { role: "user" | "assistant"; content: Block[] }[]),
  toChatItems: (messages, labelFor) => toChatItems(messages as unknown as StoredMessage[], labelFor),
  run: runClaude,
  errorMessage,
  isAbort: (error) => error instanceof Anthropic.APIUserAbortError,
};
