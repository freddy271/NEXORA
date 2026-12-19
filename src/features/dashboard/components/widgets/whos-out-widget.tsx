import Link from "next/link";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { OptionBadge } from "../../../shared/components/option-badge";
import { formatDate, initials } from "../../../shared/format";
import { TIME_OFF_TYPE } from "../../../team/options";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";

type Team = NonNullable<DashboardData["team"]>;

function Person({ href, name, detail, badge }: { href: string; name: string; detail: string; badge?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/40">
        <Avatar className="size-7">
          <AvatarFallback className="text-[10px]">{initials(name)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{name}</span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        {badge}
      </Link>
    </li>
  );
}

export function WhosOutWidget({ data }: { data: Team }) {
  const pending = data.pending ? (
    <Link
      href="/team?tab=time-off"
      className="flex items-center justify-between rounded-md border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-xs hover:bg-amber-500/10"
    >
      <span>
        {data.pending} time off {data.pending === 1 ? "request" : "requests"} to review
      </span>
      <span className="font-medium">Review</span>
    </Link>
  ) : null;

  if (!data.outToday.length && !data.upcoming.length) {
    return (
      <div className="flex h-full flex-col gap-2">
        {pending}
        <WidgetEmpty>Everyone&apos;s in today, and nobody is off this week.</WidgetEmpty>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {pending}
      {data.outToday.length ? (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Out today</p>
          <ul className="-mx-2 flex flex-col">
            {data.outToday.map((r) => (
              <Person
                key={r.id}
                href={`/team/${r.employeeId}`}
                name={r.name}
                detail={`Off until ${formatDate(r.endDate, "EEE, MMM d")}`}
                badge={<OptionBadge option={TIME_OFF_TYPE.get(r.type)} />}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {data.upcoming.length ? (
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">This week</p>
          <ul className="-mx-2 flex flex-col">
            {data.upcoming.map((r) => (
              <Person
                key={r.id}
                href={`/team/${r.employeeId}`}
                name={r.name}
                detail={
                  r.startDate === r.endDate
                    ? formatDate(r.startDate, "EEE, MMM d")
                    : `${formatDate(r.startDate, "EEE, MMM d")} – ${formatDate(r.endDate, "MMM d")}`
                }
                badge={<OptionBadge option={TIME_OFF_TYPE.get(r.type)} />}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
