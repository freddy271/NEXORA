import { Building2, Handshake, User } from "lucide-react";
import Link from "next/link";

import { fullName } from "../../shared/format";
import { projectColorClass } from "../../shared/options";
import type { Lookups, Task } from "../../shared/types";

export interface LookupMaps {
  projects: Map<string, Lookups["projects"][number]>;
  contacts: Map<string, Lookups["contacts"][number]>;
  companies: Map<string, Lookups["companies"][number]>;
  deals: Map<string, Lookups["deals"][number]>;
  members: Map<string, Lookups["members"][number]>;
}

export function buildLookupMaps(lookups: Lookups): LookupMaps {
  return {
    projects: new Map(lookups.projects.map((p) => [p.id, p])),
    contacts: new Map(lookups.contacts.map((c) => [c.id, c])),
    companies: new Map(lookups.companies.map((c) => [c.id, c])),
    deals: new Map(lookups.deals.map((d) => [d.id, d])),
    members: new Map(lookups.members.map((m) => [m.user_id, m])),
  };
}

/** Chips linking a task to its project and CRM records. */
export function TaskLinks({
  task,
  maps,
  hide = [],
}: {
  task: Task;
  maps: LookupMaps;
  hide?: ("project" | "contact" | "company" | "deal")[];
}) {
  const project = task.project_id ? maps.projects.get(task.project_id) : undefined;
  const contact = task.contact_id ? maps.contacts.get(task.contact_id) : undefined;
  const company = task.company_id ? maps.companies.get(task.company_id) : undefined;
  const deal = task.deal_id ? maps.deals.get(task.deal_id) : undefined;
  const chip =
    "inline-flex max-w-40 items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

  return (
    <>
      {project && !hide.includes("project") ? (
        <Link href={`/projects/${project.id}`} className={chip} onClick={(e) => e.stopPropagation()}>
          <span className={`size-2 shrink-0 rounded-sm ${projectColorClass(project.color)}`} />
          <span className="truncate">{project.name}</span>
        </Link>
      ) : null}
      {contact && !hide.includes("contact") ? (
        <Link href={`/crm/contacts/${contact.id}`} className={chip} onClick={(e) => e.stopPropagation()}>
          <User className="size-3 shrink-0" />
          <span className="truncate">{fullName(contact.first_name, contact.last_name)}</span>
        </Link>
      ) : null}
      {company && !hide.includes("company") ? (
        <Link href={`/crm/companies/${company.id}`} className={chip} onClick={(e) => e.stopPropagation()}>
          <Building2 className="size-3 shrink-0" />
          <span className="truncate">{company.name}</span>
        </Link>
      ) : null}
      {deal && !hide.includes("deal") ? (
        <span className={chip}>
          <Handshake className="size-3 shrink-0" />
          <span className="truncate">{deal.title}</span>
        </span>
      ) : null}
    </>
  );
}
