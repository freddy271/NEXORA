import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { runAssistant, type TurnUsage } from "@/features/assistant/agent";
import {
  ASSISTANT_MODEL,
  getAnthropic,
  isAssistantConfigured,
  MAX_HISTORY_MESSAGES,
  MAX_QUESTION_LENGTH,
} from "@/features/assistant/config";
import { workspaceContext } from "@/features/assistant/prompt";
import { countRequestsThisMonth, getConversation, getMessages } from "@/features/assistant/queries";
import { availableTools } from "@/features/assistant/tools";
import { repairHistory, titleFrom, type AssistantEvent } from "@/features/assistant/transcript";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getMembers } from "@/features/shared/lookups";
import { getCurrentUser } from "@/lib/auth";
import { billingErrorResponse, requireFeature, requireWithinLimit } from "@/lib/billing/server";
import type { Json } from "@/lib/supabase/database.types";

/** Tool loops can take a while; streaming keeps the connection busy. */
export const maxDuration = 300;

const bodySchema = z.object({
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1, { error: "Type a question first." }).max(MAX_QUESTION_LENGTH, {
    error: `Questions can be up to ${MAX_QUESTION_LENGTH} characters.`,
  }),
  timeZone: z.string().max(64).optional(),
});

function localDate(timeZone: string): { today: string; timeZone: string } {
  try {
    // en-CA formats as YYYY-MM-DD.
    return { today: new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date()), timeZone };
  } catch {
    return { today: new Date().toISOString().slice(0, 10), timeZone: "UTC" };
  }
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

/**
 * POST { conversationId?, message, timeZone? } → newline-delimited JSON events
 * (see AssistantEvent). Requires a plan with the AI assistant and enforces the
 * plan's monthly request limit before calling the model.
 */
export async function POST(request: NextRequest) {
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Sign in to use the assistant." }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const { conversationId, message } = parsed.data;

  let billing;
  try {
    billing = await requireFeature("aiAssistant");
  } catch (error) {
    const res = billingErrorResponse(error);
    if (res) return res;
    throw error;
  }

  if (!isAssistantConfigured()) {
    return NextResponse.json(
      { error: "The AI assistant isn't set up on this server yet (ANTHROPIC_API_KEY is missing)." },
      { status: 503 },
    );
  }

  const ctx = await getModuleContext();

  try {
    await requireWithinLimit("aiRequestsPerMonth", (await countRequestsThisMonth(ctx)) + 1);
  } catch (error) {
    const res = billingErrorResponse(error);
    if (res) return res;
    throw error;
  }

  // Load or start the conversation (RLS: only the user's own).
  let conversation: { id: string; title: string };
  let history: Awaited<ReturnType<typeof getMessages>> = [];
  if (conversationId) {
    const existing = await getConversation(ctx, conversationId);
    if (!existing) return NextResponse.json({ error: "This conversation no longer exists." }, { status: 404 });
    conversation = existing;
    history = await getMessages(ctx, conversationId);
    if (history.length >= MAX_HISTORY_MESSAGES) {
      return NextResponse.json(
        { error: "This conversation has reached its length limit. Start a new conversation to keep going." },
        { status: 409 },
      );
    }
  } else {
    const { data, error } = await ctx.supabase
      .from("ai_conversations")
      .insert({ workspace_id: ctx.workspaceId, user_id: ctx.userId, title: titleFrom(message) })
      .select("id, title")
      .single();
    if (error) {
      console.error("[assistant] create conversation", error);
      return NextResponse.json({ error: "Couldn't start a conversation. Please try again." }, { status: 500 });
    }
    conversation = data;
  }

  const persist = async (messages: Anthropic.Beta.BetaMessageParam[]) => {
    const { error } = await ctx.supabase.from("ai_messages").insert(
      messages.map((m) => ({
        conversation_id: conversation.id,
        workspace_id: ctx.workspaceId,
        user_id: ctx.userId,
        role: m.role,
        content: (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content) as unknown as Json[],
      })),
    );
    if (error) throw new Error(`Failed to save messages: ${error.message}`);
  };

  const question: Anthropic.Beta.BetaMessageParam = { role: "user", content: [{ type: "text", text: message }] };
  const [members, usageRow] = await Promise.all([
    getMembers(ctx),
    ctx.supabase
      .from("ai_usage_events")
      .insert({ workspace_id: ctx.workspaceId, user_id: ctx.userId, conversation_id: conversation.id, model: ASSISTANT_MODEL })
      .select("id")
      .single(),
    persist([question]),
  ]);
  if (usageRow.error) console.error("[assistant] usage event", usageRow.error);

  const writer = canWrite(ctx.role);
  const tools = availableTools(billing.plan, writer);
  const { today, timeZone } = localDate(parsed.data.timeZone ?? "UTC");
  const toolCtx = { ...ctx, members, canWrite: writer, today };
  const context = workspaceContext({
    workspaceName: ctx.workspace.name,
    userName: billing.user.fullName,
    role: ctx.role,
    today,
    timeZone,
    tools,
  });

  const usage: TurnUsage = { inputTokens: 0, outputTokens: 0 };
  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: AssistantEvent) => {
        if (abort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          abort.abort();
        }
      };

      void (async () => {
        send({ type: "conversation", id: conversation.id, title: conversation.title });
        try {
          for await (const event of runAssistant({
            client: getAnthropic(),
            ctx: toolCtx,
            tools,
            context,
            messages: [...repairHistory(history.map(({ role, content }) => ({ role, content }))), question],
            persist,
            signal: abort.signal,
            usage,
          })) {
            send(event);
          }
          send({ type: "done" });
        } catch (error) {
          if (!(error instanceof Anthropic.APIUserAbortError) && !abort.signal.aborted) {
            console.error("[assistant] turn failed", error);
            send({ type: "error", message: errorMessage(error) });
          }
        } finally {
          if (usageRow.data) {
            await ctx.supabase
              .from("ai_usage_events")
              .update({ input_tokens: usage.inputTokens, output_tokens: usage.outputTokens })
              .eq("id", usageRow.data.id);
          }
          try {
            controller.close();
          } catch {
            // Already closed by a disconnect.
          }
        }
      })();
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
