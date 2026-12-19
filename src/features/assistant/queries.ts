import "server-only";

import { startOfMonth } from "date-fns";

import type { ModuleContext } from "../shared/context";
import { MAX_HISTORY_MESSAGES } from "./config";
import type { StoredMessage } from "./transcript";

export interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
}

/** The signed-in user's own conversations in the active workspace (RLS: private per user). */
export async function listConversations({ supabase, workspaceId, userId }: ModuleContext): Promise<ConversationSummary[]> {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, updated_at")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`Failed to load conversations: ${error.message}`);
  return data ?? [];
}

export async function getConversation({ supabase, workspaceId, userId }: ModuleContext, id: string) {
  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, updated_at, provider")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Failed to load conversation: ${error.message}`);
  return data;
}

/**
 * Stored API messages, oldest first. History is replayed unchanged (no
 * trimming), so conversations are capped at MAX_HISTORY_MESSAGES instead.
 */
export async function getMessages({ supabase, workspaceId }: ModuleContext, conversationId: string): Promise<StoredMessage[]> {
  const { data, error } = await supabase
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("workspace_id", workspaceId)
    .eq("conversation_id", conversationId)
    .order("seq", { ascending: true })
    .limit(MAX_HISTORY_MESSAGES + 50);
  if (error) throw new Error(`Failed to load messages: ${error.message}`);
  return (data ?? []) as unknown as StoredMessage[];
}

/** Questions asked in this workspace since the start of the month (all members). */
export async function countRequestsThisMonth({ supabase, workspaceId }: ModuleContext): Promise<number> {
  const { count, error } = await supabase
    .from("ai_usage_events")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", startOfMonth(new Date()).toISOString());
  if (error) throw new Error(`Failed to load AI usage: ${error.message}`);
  return count ?? 0;
}
