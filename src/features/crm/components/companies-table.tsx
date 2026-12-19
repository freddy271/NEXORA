"use client";

import { Globe, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
import { formatCurrency } from "../../shared/format";
import type { Company, Member } from "../../shared/types";

export interface CompanyStats {
  contacts: number;
  openDeals: number;
  pipelineValue: number;
}

export function CompaniesTable({
  companies,
  stats,
  members,
  canEdit,
  onEdit,
  onDelete,
}: {
  companies: Company[];
  stats: Map<string, CompanyStats>;
  members: Map<string, Member>;
  canEdit: boolean;
  onEdit: (c: Company) => void;
  onDelete: (c: Company) => void;
}) {
  const router = useRouter();
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Company</TableHead>
            <TableHead className="hidden md:table-cell">Industry</TableHead>
            <TableHead className="text-right">Contacts</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Open pipeline</TableHead>
            <TableHead className="hidden lg:table-cell">Owner</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {companies.map((c) => {
            const s = stats.get(c.id);
            return (
              <TableRow key={c.id} className="cursor-pointer" onClick={() => router.push(`/crm/companies/${c.id}`)}>
                <TableCell className="pl-4">
                  <div className="flex items-center gap-3">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-xs font-semibold text-muted-foreground">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/crm/companies/${c.id}`}
                        className="block truncate font-medium hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.name}
                      </Link>
                      {c.website ? (
                        <a
                          href={c.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Globe className="size-3" />
                          {c.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                        </a>
                      ) : null}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{c.industry ?? "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{s?.contacts ?? 0}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {s?.openDeals ? (
                    <span>
                      {formatCurrency(s.pipelineValue)}{" "}
                      <span className="text-xs text-muted-foreground">
                        · {s.openDeals} {s.openDeals === 1 ? "deal" : "deals"}
                      </span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  {c.owner_id ? <MemberAvatar member={members.get(c.owner_id)} /> : <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {canEdit ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`} className="text-muted-foreground">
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
