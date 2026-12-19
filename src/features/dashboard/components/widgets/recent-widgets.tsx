import { CalendarDays, Mail, MessageSquareText, Phone, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { OptionBadge } from "../../../shared/components/option-badge";
import { RelativeTime } from "../../../shared/components/relative-time";
import { fullName, initials } from "../../../shared/format";
import { LIFECYCLE_STAGE, type ActivityType } from "../../../shared/options";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";

const ICONS: Record<ActivityType, LucideIcon> = {
  note: MessageSquareText,
  call: Phone,
  email: Mail,
  meeting: CalendarDays,
};

export function RecentActivityWidget({ activities }: { activities: DashboardData["activities"] }) {
  if (!activities.length) return <WidgetEmpty>Notes, calls and meetings you log on contacts and projects show up here.</WidgetEmpty>;
  return (
    <ul className="-mx-2 flex flex-col">
      {activities.map((a) => {
        const Icon = ICONS[a.type];
        const body = (
          <>
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border text-muted-foreground">
              <Icon className="size-3" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{a.subject}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {a.context ? `${a.context} · ` : ""}
                <RelativeTime value={a.occurred_at} />
              </span>
            </span>
          </>
        );
        return (
          <li key={a.id}>
            {a.href ? (
              <Link href={a.href} className="flex gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/40">
                {body}
              </Link>
            ) : (
              <div className="flex gap-2.5 px-2 py-1.5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function RecentContactsWidget({ contacts }: { contacts: DashboardData["recentContacts"] }) {
  if (!contacts.length) {
    return (
      <WidgetEmpty
        action={
          <Link href="/crm" className="text-xs font-medium text-foreground hover:underline">
            Add a contact
          </Link>
        }
      >
        No contacts yet.
      </WidgetEmpty>
    );
  }
  return (
    <ul className="-mx-2 flex flex-col">
      {contacts.map((c) => {
        const name = fullName(c.first_name, c.last_name);
        return (
          <li key={c.id}>
            <Link href={`/crm/contacts/${c.id}`} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/40">
              <Avatar className="size-7">
                <AvatarFallback className="text-[10px]">{initials(name)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {c.job_title ? `${c.job_title} · ` : ""}
                  <RelativeTime value={c.created_at} />
                </span>
              </span>
              <OptionBadge option={LIFECYCLE_STAGE.get(c.lifecycle_stage)} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
