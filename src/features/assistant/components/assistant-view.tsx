"use client";

import { AlertCircle, History, KeyRound, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import type { ConversationSummary } from "../queries";
import type { ChatItem } from "../transcript";
import { ChatMessage } from "./chat-message";
import { Composer } from "./composer";
import { ConversationList } from "./conversation-list";
import { useAssistantChat } from "./use-assistant-chat";

const SUGGESTIONS = [
  { title: "What needs my attention?", prompt: "What should I focus on today? Look at overdue and upcoming tasks, projects due soon and deals closing soon." },
  { title: "Overdue and due this week", prompt: "Which tasks are overdue or due in the next 7 days? Group them by project." },
  { title: "Pipeline summary", prompt: "Summarize my sales pipeline: total open value, weighted value, and the biggest deals by stage." },
  { title: "Projects at risk", prompt: "Which active projects look behind schedule based on their due dates and task progress?" },
];

function UsageMeter({ used, limit }: { used: number; limit: number | null }) {
  if (limit === null) return <span>{used.toLocaleString()} requests this month</span>;
  const left = Math.max(0, limit - used);
  return (
    <span className={left === 0 ? "text-destructive" : undefined}>
      {used.toLocaleString()} of {limit.toLocaleString()} requests used this month
    </span>
  );
}

export function AssistantView({
  conversations,
  activeId,
  initialMessages,
  missingConversation,
  configured,
  providerMissing,
  canWrite,
  usage,
  userName,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  initialMessages: ChatItem[];
  missingConversation: boolean;
  configured: boolean;
  /** The open conversation used an AI service that is no longer set up (another one is). */
  providerMissing: boolean;
  canWrite: boolean;
  usage: { used: number; limit: number | null };
  userName: string | null;
}) {
  const router = useRouter();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [used, setUsed] = useState(usage.used);
  const [title, setTitle] = useState(conversations.find((c) => c.id === activeId)?.title ?? null);

  const onConversation = useCallback((id: string, newTitle: string) => {
    setTitle(newTitle);
    // Keep the URL shareable with yourself without remounting mid-answer.
    window.history.replaceState(null, "", `/assistant?c=${id}`);
  }, []);
  const onFinished = useCallback(() => router.refresh(), [router]);

  const chat = useAssistantChat({ initialMessages, conversationId: activeId, onConversation, onFinished });
  const limitReached = usage.limit !== null && used >= usage.limit;

  // Follow the answer while it streams, unless the user scrolled up to read.
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [chat.items]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const send = async (text: string) => {
    pinned.current = true;
    const ok = await chat.send(text);
    if (ok) setUsed((u) => u + 1);
    return ok;
  };

  const disabledReason = providerMissing
    ? "Start a new conversation to keep going"
    : !configured
      ? "The assistant isn't connected yet"
      : limitReached
      ? "Monthly AI request limit reached"
      : undefined;
  const firstName = userName?.split(" ")[0];

  return (
    <div className="flex h-[calc(100svh-3rem)] min-h-0">
      <aside className="hidden w-64 shrink-0 border-r bg-muted/20 md:block">
        <ConversationList conversations={conversations} activeId={activeId} />
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3 sm:px-4">
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Conversation history">
                <History />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="border-b">
                <SheetTitle>Conversations</SheetTitle>
              </SheetHeader>
              <ConversationList
                conversations={conversations}
                activeId={activeId}
                onNavigate={() => setHistoryOpen(false)}
              />
            </SheetContent>
          </Sheet>
          <h1 className="truncate text-sm font-medium">{title ?? "New conversation"}</h1>
          {!canWrite ? (
            <span className="ml-auto shrink-0 rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground">
              Read-only
            </span>
          ) : null}
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
            {missingConversation ? (
              <Alert>
                <AlertCircle />
                <AlertTitle>Conversation not found</AlertTitle>
                <AlertDescription>It may have been deleted, or it belongs to another workspace.</AlertDescription>
              </Alert>
            ) : null}

            {chat.items.length === 0 ? (
              <div className="flex flex-col items-center pt-[8vh] text-center">
                <span className="mb-4 inline-flex size-11 items-center justify-center rounded-xl border bg-background shadow-xs">
                  <Sparkles className="size-5 text-primary" />
                </span>
                <h2 className="text-lg font-semibold tracking-tight">
                  {firstName ? `How can I help, ${firstName}?` : "How can I help?"}
                </h2>
                <p className="mt-1.5 max-w-md text-sm text-pretty text-muted-foreground">
                  Ask about your tasks, projects, customers and deals.{" "}
                  {canWrite ? "I can also create and update tasks and log notes for you." : "You have view-only access, so I can read data but not change it."}
                </p>
                <div className="mt-6 grid w-full max-w-xl gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s.title}
                      type="button"
                      disabled={!configured || limitReached || chat.streaming}
                      onClick={() => void send(s.prompt)}
                      className="rounded-lg border bg-card px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
                    >
                      <span className="font-medium">{s.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{s.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chat.items.map((item) => <ChatMessage key={item.id} item={item} />)
            )}
          </div>
        </div>

        <div className="shrink-0 px-4 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl space-y-2">
            {providerMissing ? (
              <Alert>
                <KeyRound />
                <AlertTitle>This conversation is read-only</AlertTitle>
                <AlertDescription>
                  It was started with an AI service that isn&rsquo;t set up anymore. Start a new conversation to keep
                  going.
                </AlertDescription>
              </Alert>
            ) : !configured ? (
              <Alert>
                <KeyRound />
                <AlertTitle>The assistant isn&rsquo;t connected yet</AlertTitle>
                <AlertDescription>
                  Whoever hosts this Nexora workspace needs to add an AI key to the server environment and restart it:
                  GEMINI_API_KEY (free from Google AI Studio) or ANTHROPIC_API_KEY.
                </AlertDescription>
              </Alert>
            ) : null}
            {chat.error ? (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Couldn&rsquo;t answer</AlertTitle>
                <AlertDescription>{chat.error}</AlertDescription>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="absolute top-2 right-2"
                  aria-label="Dismiss"
                  onClick={() => chat.setError(null)}
                >
                  <X />
                </Button>
              </Alert>
            ) : null}
            <Composer
              onSend={send}
              onStop={chat.stop}
              streaming={chat.streaming}
              disabled={Boolean(disabledReason)}
              disabledReason={disabledReason}
              footer={<UsageMeter used={used} limit={usage.limit} />}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
