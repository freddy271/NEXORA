"use client";

import { CalendarDays, Mail, MessageSquareText, Phone, Trash2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { memberName } from "../../shared/components/member-avatar";
import { useAction } from "../../shared/components/use-action";
import { formatDate, formatRelative } from "../../shared/format";
import { ACTIVITY_TYPE, type ActivityType } from "../../shared/options";
import type { Activity, Member } from "../../shared/types";
import { createActivity, deleteActivity } from "../actions";

const ICONS: Record<ActivityType, LucideIcon> = {
  note: MessageSquareText,
  call: Phone,
  email: Mail,
  meeting: CalendarDays,
};

export function ActivityTimeline({
  activities: initial,
  link,
  members,
  canEdit,
}: {
  activities: Activity[];
  /** What new activities are attached to. */
  link: { contact_id?: string; company_id?: string; deal_id?: string; project_id?: string };
  members: Member[];
  canEdit: boolean;
}) {
  const [activities, setActivities] = useState(initial);
  const [synced, setSynced] = useState(initial);
  if (initial !== synced) {
    setSynced(initial);
    setActivities(initial);
  }

  const [type, setType] = useState<ActivityType>("note");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [expanded, setExpanded] = useState(false);
  const save = useAction(createActivity, { success: "Activity logged" });
  const memberMap = new Map(members.map((m) => [m.user_id, m]));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const saved = await save.run({ type, subject, body, ...link });
    if (saved) {
      setActivities((a) => [saved, ...a]);
      setSubject("");
      setBody("");
      setExpanded(false);
    }
  }

  async function onDelete(activity: Activity) {
    setActivities((a) => a.filter((x) => x.id !== activity.id));
    const result = await deleteActivity(activity.id);
    if (!result.ok) {
      setActivities((a) => [...a, activity].sort((x, y) => y.occurred_at.localeCompare(x.occurred_at)));
      toast.error(result.error);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <form onSubmit={onSubmit} className="rounded-xl border bg-card p-3" noValidate>
          <div className="mb-2 flex gap-1" role="radiogroup" aria-label="Activity type">
            {ACTIVITY_TYPE.options.map((o) => {
              const Icon = ICONS[o.value];
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={type === o.value}
                  onClick={() => setType(o.value)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    type === o.value && "bg-muted text-foreground",
                  )}
                >
                  <Icon className="size-3.5" /> {o.label}
                </button>
              );
            })}
          </div>
          <Input
            value={subject}
            maxLength={200}
            onFocus={() => setExpanded(true)}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={
              type === "note" ? "Add a note…" : type === "call" ? "Log a call…" : type === "email" ? "Log an email…" : "Log a meeting…"
            }
            aria-label="Activity summary"
            aria-invalid={Boolean(save.fieldErrors.subject) || undefined}
          />
          {expanded ? (
            <>
              <Textarea
                value={body}
                maxLength={10_000}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                placeholder="Details (optional)"
                aria-label="Activity details"
                className="mt-2"
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setExpanded(false);
                    setSubject("");
                    setBody("");
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={save.pending || !subject.trim()}>
                  {save.pending ? "Saving…" : "Log activity"}
                </Button>
              </div>
            </>
          ) : null}
        </form>
      ) : null}

      {activities.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          No activity yet. Notes, calls, emails and meetings will appear here.
        </p>
      ) : (
        <ol className="relative space-y-4 pl-8 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-border">
          {activities.map((a) => {
            const Icon = ICONS[a.type];
            const author = a.created_by ? memberMap.get(a.created_by) : undefined;
            return (
              <li key={a.id} className="group relative">
                <span className="absolute top-0.5 -left-8 flex size-7 items-center justify-center rounded-full border bg-background text-muted-foreground">
                  <Icon className="size-3.5" />
                </span>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{a.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {ACTIVITY_TYPE.get(a.type).label}
                      {author ? ` · ${memberName(author)}` : ""} ·{" "}
                      <time dateTime={a.occurred_at} title={formatDate(a.occurred_at, "PPpp")} suppressHydrationWarning>
                        {formatRelative(a.occurred_at)}
                      </time>
                    </p>
                    {a.body ? <p className="mt-1.5 text-sm whitespace-pre-wrap text-muted-foreground">{a.body}</p> : null}
                  </div>
                  {canEdit ? (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Delete activity"
                      onClick={() => onDelete(a)}
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
