import "server-only";

import { isProviderId, type ProviderId } from "./providers/types";

export { MAX_QUESTION_LENGTH } from "./transcript";

/** Claude model when the provider is "anthropic". Override with ANTHROPIC_MODEL. */
export const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

/**
 * Gemini model when the provider is "gemini". Override with GEMINI_MODEL.
 * The default is a Flash model included in Google's free API tier.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

/** Most model round trips (tool calls) for one question before stopping. */
export const MAX_STEPS = 10;

/** Most stored API messages replayed per request (keeps long chats bounded). */
export const MAX_HISTORY_MESSAGES = 200;

/**
 * Which AI service new conversations use. AI_PROVIDER ("gemini" or
 * "anthropic") wins; otherwise the first one with a key: Claude, then Gemini.
 * Returns null when no key is set.
 */
export function activeProviderId(): ProviderId | null {
  const chosen = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (isProviderId(chosen)) return chosen;
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return null;
}
