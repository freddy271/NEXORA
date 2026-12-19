import "server-only";

import { activeProviderId } from "../config";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { isProviderId, type AssistantProvider, type ProviderId } from "./types";

const PROVIDERS: Record<ProviderId, AssistantProvider> = {
  anthropic: anthropicProvider,
  gemini: geminiProvider,
};

/** The provider a stored conversation runs on (conversations never switch provider). */
export function getProvider(id: string | null | undefined): AssistantProvider | null {
  return isProviderId(id) ? PROVIDERS[id] : null;
}

/** The provider new conversations use, or null when no AI key is set. */
export function activeProvider(): AssistantProvider | null {
  const provider = getProvider(activeProviderId());
  return provider?.isConfigured() ? provider : null;
}

export type { AssistantProvider, ProviderId, ProviderMessage, TurnUsage } from "./types";
