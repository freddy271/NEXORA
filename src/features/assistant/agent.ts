import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import { ASSISTANT_MODEL, MAX_STEPS } from "./config";
import { SYSTEM_PROMPT } from "./prompt";
import { apiTools, runTool, type AssistantTool, type ToolContext } from "./tools";
import { replayableContent, type AssistantEvent } from "./transcript";

type MessageParam = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlockParam;

export interface TurnUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface RunOptions {
  client: Anthropic;
  ctx: ToolContext;
  tools: AssistantTool[];
  /** Per-request facts (date, user, role) appended after the cached system prompt. */
  context: string;
  /** Prior conversation plus the new question, oldest first. */
  messages: MessageParam[];
  /** Saves new API messages in order. Called after each completed step. */
  persist: (messages: MessageParam[]) => Promise<void>;
  signal: AbortSignal;
  usage: TurnUsage;
}

/**
 * The agent loop: stream a reply, run the tools Claude asks for with the
 * user's own RLS session, feed results back, and repeat until Claude answers
 * or MAX_STEPS is reached. Yields UI events as they happen.
 */
export async function* runAssistant(opts: RunOptions): AsyncGenerator<AssistantEvent> {
  const { client, ctx, tools, signal, usage } = opts;
  const messages = [...opts.messages];
  const toolDefs = apiTools(tools);
  let retries = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    yield { type: "step" };
    let message: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream(
        {
          model: ASSISTANT_MODEL,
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
      if (content.length) await opts.persist([{ role: "assistant", content }]);
      yield { type: "notice", text: "I can't help with that request." };
      return;
    }

    if (!toolUses.length || message.stop_reason === "max_tokens") {
      // A tool input cut off at max_tokens may parse as a valid partial object: never run it.
      const finalContent = message.stop_reason === "max_tokens" ? content.filter((b) => b.type !== "tool_use") : content;
      if (finalContent.length) await opts.persist([{ role: "assistant", content: finalContent }]);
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
    await opts.persist([assistantTurn, toolResults]);
    messages.push(assistantTurn, toolResults);
  }

  yield {
    type: "notice",
    text: "I stopped after several steps without finishing. Try a more specific question.",
  };
}
