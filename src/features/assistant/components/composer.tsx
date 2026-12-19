"use client";

import { ArrowUp, Square } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { MAX_QUESTION_LENGTH } from "../transcript";


export function Composer({
  onSend,
  onStop,
  streaming,
  disabled,
  disabledReason,
  footer,
}: {
  onSend: (text: string) => Promise<boolean>;
  onStop: () => void;
  streaming: boolean;
  disabled?: boolean;
  disabledReason?: string;
  footer?: React.ReactNode;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const tooLong = value.length > MAX_QUESTION_LENGTH;
  const canSend = !disabled && !streaming && value.trim().length > 0 && !tooLong;

  async function submit() {
    if (!canSend) return;
    const text = value;
    setValue("");
    const ok = await onSend(text);
    // Put the question back if it never reached the server.
    if (!ok) setValue(text);
    ref.current?.focus();
  }

  return (
    <div className="space-y-1.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className={cn(
          "flex items-end gap-2 rounded-xl border bg-background p-2 shadow-xs transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
          disabled && "opacity-60",
        )}
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask the assistant
        </label>
        <textarea
          id="assistant-input"
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          disabled={disabled}
          placeholder={disabledReason ?? "Ask about your tasks, projects, customers or deals…"}
          aria-invalid={tooLong || undefined}
          className="field-sizing-content max-h-48 min-h-9 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
        {streaming ? (
          <Button type="button" size="icon" variant="secondary" onClick={onStop} aria-label="Stop answering">
            <Square className="size-3.5 fill-current" />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!canSend} aria-label="Send">
            <ArrowUp className="size-4" />
          </Button>
        )}
      </form>
      <div className="flex items-center justify-between gap-3 px-1 text-xs text-muted-foreground">
        <span className={cn(tooLong && "text-destructive")}>
          {tooLong
            ? `${value.length.toLocaleString()} / ${MAX_QUESTION_LENGTH.toLocaleString()} characters`
            : "Enter to send, Shift + Enter for a new line"}
        </span>
        {footer}
      </div>
    </div>
  );
}
