import "server-only";

import Anthropic from "@anthropic-ai/sdk";

export { MAX_QUESTION_LENGTH } from "./transcript";

/** Claude model behind the assistant. Override with ANTHROPIC_MODEL. */
export const ASSISTANT_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/** Most model round trips (tool calls) for one question before stopping. */
export const MAX_STEPS = 10;

/** Most stored API messages replayed per request (keeps long chats bounded). */
export const MAX_HISTORY_MESSAGES = 200;

export function isAssistantConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;

/** Server-only Claude client. The API key never leaves the server. */
export function getAnthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set.");
  // authToken: null so an ANTHROPIC_AUTH_TOKEN in the environment is never sent instead.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, authToken: null });
  return client;
}
