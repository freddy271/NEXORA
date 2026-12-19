"use client";

import { AlertCircle, ArrowUpRight, Check, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { Markdown } from "./markdown";
import type { LiveChatItem, LiveChatPart } from "./use-assistant-chat";

function ToolStep({ part }: { part: Extract<LiveChatPart, { type: "tool" }> }) {
  const running = part.status === "running";
  const failed = part.status === "error";
  const text = running ? `${part.label}…` : (part.summary ?? part.label);
  const content = (
    <>
      <span
        className={cn(
          "flex size-4 items-center justify-center rounded-full",
          failed ? "text-destructive" : running ? "text-muted-foreground" : "bg-primary/10 text-primary",
        )}
      >
        {running ? (
          <Loader2 className="size-3 animate-spin" />
        ) : failed ? (
          <AlertCircle className="size-3.5" />
        ) : (
          <Check className="size-2.5" strokeWidth={3} />
        )}
      </span>
      <span className="truncate">{text}</span>
      {part.href && !running && !failed ? <ArrowUpRight className="size-3 shrink-0 opacity-60" /> : null}
    </>
  );
  const className =
    "inline-flex max-w-full items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs text-muted-foreground";
  return part.href && !running && !failed ? (
    <Link href={part.href} className={cn(className, "transition-colors hover:bg-muted hover:text-foreground")}>
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}

export function ChatMessage({ item }: { item: LiveChatItem }) {
  if (item.role === "user") {
    const text = item.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-muted px-3.5 py-2 text-sm leading-relaxed whitespace-pre-wrap">
          {text}
        </div>
      </div>
    );
  }

  // Consecutive tool calls are shown together as a row of steps.
  const groups: (LiveChatPart | Extract<LiveChatPart, { type: "tool" }>[])[] = [];
  for (const part of item.parts) {
    const last = groups.at(-1);
    if (part.type === "tool") {
      if (Array.isArray(last)) last.push(part);
      else groups.push([part]);
    } else {
      groups.push(part);
    }
  }
  const empty = item.parts.length === 0;

  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border bg-background shadow-xs">
        <Sparkles className="size-3.5 text-primary" />
      </span>
      <div className="min-w-0 flex-1 space-y-3 pt-1">
        {empty && item.pending ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Thinking…
          </p>
        ) : null}
        {empty && !item.pending ? <p className="text-sm text-muted-foreground">No answer was returned.</p> : null}
        {groups.map((g, i) =>
          Array.isArray(g) ? (
            <div key={i} className="flex flex-wrap gap-1.5">
              {g.map((part) => (
                <ToolStep key={part.id} part={part} />
              ))}
            </div>
          ) : g.type === "text" ? (
            <Markdown key={i} text={g.text} />
          ) : g.type === "notice" ? (
            <p key={i} className="text-sm text-muted-foreground italic">
              {g.text}
            </p>
          ) : null,
        )}
        {item.pending && !empty && item.parts.at(-1)?.type === "tool" &&
        !item.parts.some((p) => p.type === "tool" && p.status === "running") ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> Working on the answer…
          </p>
        ) : null}
      </div>
    </div>
  );
}
