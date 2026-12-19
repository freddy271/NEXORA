"use client";

import { Mail, MoreHorizontal, Pencil, Phone, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { MemberAvatar } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { RelativeTime } from "../../shared/components/relative-time";
import { fullName, initials } from "../../shared/format";
import { LIFECYCLE_STAGE } from "../../shared/options";
import type { Company, Contact, Member } from "../../shared/types";

export function ContactsTable({
  contacts,
  companies,
  members,
  canEdit,
  onEdit,
  onDelete,
  hideCompany = false,
}: {
  contacts: Contact[];
  companies: Map<string, Pick<Company, "id" | "name">>;
  members: Map<string, Member>;
  canEdit: boolean;
  onEdit: (c: Contact) => void;
  onDelete: (c: Contact) => void;
  hideCompany?: boolean;
}) {
  const router = useRouter();
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Name</TableHead>
            {!hideCompany ? <TableHead className="hidden md:table-cell">Company</TableHead> : null}
            <TableHead>Stage</TableHead>
            <TableHead className="hidden lg:table-cell">Contact</TableHead>
            <TableHead className="hidden lg:table-cell">Owner</TableHead>
            <TableHead className="hidden xl:table-cell">Added</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {contacts.map((c) => {
            const name = fullName(c.first_name, c.last_name);
            const company = c.company_id ? companies.get(c.company_id) : undefined;
            return (
              <TableRow key={c.id} className="cursor-pointer" onClick={() => router.push(`/crm/contacts/${c.id}`)}>
                <TableCell className="pl-4">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-8">
                      <AvatarFallback className="text-xs">{initials(name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <Link
                        href={`/crm/contacts/${c.id}`}
                        className="block truncate font-medium hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {name}
                      </Link>
                      {c.job_title ? <p className="truncate text-xs text-muted-foreground">{c.job_title}</p> : null}
                    </div>
                  </div>
                </TableCell>
                {!hideCompany ? (
                  <TableCell className="hidden md:table-cell">
                    {company ? (
                      <Link
                        href={`/crm/companies/${company.id}`}
                        className="text-muted-foreground hover:text-foreground hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {company.name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                ) : null}
                <TableCell>
                  <OptionBadge option={LIFECYCLE_STAGE.get(c.lifecycle_stage)} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {c.email ? (
                      <Button variant="ghost" size="icon-sm" asChild>
                        <a href={`mailto:${c.email}`} aria-label={`Email ${name}`} title={c.email}>
                          <Mail />
                        </a>
                      </Button>
                    ) : null}
                    {c.phone ? (
                      <Button variant="ghost" size="icon-sm" asChild>
                        <a href={`tel:${c.phone}`} aria-label={`Call ${name}`} title={c.phone}>
                          <Phone />
                        </a>
                      </Button>
                    ) : null}
                    {!c.email && !c.phone ? <span className="text-muted-foreground">—</span> : null}
                  </div>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  {c.owner_id ? <MemberAvatar member={members.get(c.owner_id)} /> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="hidden text-muted-foreground xl:table-cell"><RelativeTime value={c.created_at} /></TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {canEdit ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`} className="text-muted-foreground">
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => onEdit(c)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(c)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
