import type { AssistantTool, ToolContext } from "../tools";
import type { AssistantEvent, ChatItem } from "../transcript";

/** AI services the assistant can run on. Stored per conversation in ai_conversations.provider. */
export const PROVIDER_IDS = ["anthropic", "gemini"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && (PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * One stored API message, in the provider's own format: Claude content
 * blocks for "anthropic", Gemini parts for "gemini". Saved and replayed
 * unchanged, so each provider keeps whatever it needs (thinking blocks,
 * thought signatures).
 */
export interface ProviderMessage {
  role: "user" | "assistant";
  content: unknown[];
}

export interface TurnUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface RunOptions {
  ctx: ToolContext;
  tools: AssistantTool[];
  /** Per-request facts (date, user, role) added after the fixed system prompt. */
  context: string;
  /** Prior conversation plus the new question, oldest first, already repaired. */
  messages: ProviderMessage[];
  /** Saves new API messages in order. Called after each completed step. */
  persist: (messages: ProviderMessage[]) => Promise<void>;
  signal: AbortSignal;
  usage: TurnUsage;
}

export interface AssistantProvider {
  id: ProviderId;
  /** Shown in the UI, e.g. "Gemini (free)". */
  label: string;
  model: string;
  isConfigured(): boolean;
  /** The user's question as a stored message. */
  question(text: string): ProviderMessage;
  /** Make stored history safe to send (e.g. drop tool calls that never got results). */
  repairHistory(messages: ProviderMessage[]): ProviderMessage[];
  /** Stored history as chat bubbles. */
  toChatItems(messages: (ProviderMessage & { id: string })[], labelFor: (tool: string) => string): ChatItem[];
  run(opts: RunOptions): AsyncGenerator<AssistantEvent>;
  /** A safe, helpful message for an error thrown by run(). */
  errorMessage(error: unknown): string;
  /** True when the error is the request being cancelled. */
  isAbort(error: unknown): boolean;
}
