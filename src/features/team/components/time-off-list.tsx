"use client";

import { Ban, Check, MoreHorizontal, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { OptionBadge } from "../../shared/components/option-badge";
import { formatDate, fullName } from "../../shared/format";
import { deleteTimeOff, setTimeOffStatus } from "../actions";
import { TIME_OFF_STATUS, TIME_OFF_TYPE } from "../options";
import type { Employee, TimeOffRequest } from "../types";

export function formatRange(start: string, end: string): string {
  if (start === end) return formatDate(start, "EEE, MMM d, yyyy");
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, sameYear ? "MMM d" : "MMM d, yyyy")} – ${formatDate(end, "MMM d, yyyy")}`;
}

export function TimeOffList({
  requests,
  employees,
  isAdmin,
  currentUserId,
  showPerson = true,
}: {
  requests: TimeOffRequest[];
  employees: Map<string, Employee>;
  isAdmin: boolean;
  currentUserId: string;
  showPerson?: boolean;
}) {
  const [deleting, setDeleting] = useState<TimeOffRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function setStatus(r: TimeOffRequest, status: TimeOffRequest["status"]) {
    setBusy(r.id);
    const result = await setTimeOffStatus(r.id, status);
    setBusy(null);
    if (!result.ok) return void toast.error(result.error);
    toast.success(`Request ${status}`);
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {showPerson ? <TableHead className="pl-4">Person</TableHead> : null}
            <TableHead className={showPerson ? undefined : "pl-4"}>Dates</TableHead>
            <TableHead className="hidden sm:table-cell">Type</TableHead>
            <TableHead className="text-right">Days</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {requests.map((r) => {
            const e = employees.get(r.employee_id);
            const own = r.created_by === currentUserId || e?.user_id === currentUserId;
            const canCancel = r.status === "pending" && (isAdmin || own);
            return (
              <TableRow key={r.id}>
                {showPerson ? (
                  <TableCell className="pl-4">
                    {e ? (
                      <Link href={`/team/${e.id}`} className="font-medium hover:underline">
                        {fullName(e.first_name, e.last_name)}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                ) : null}
                <TableCell className={showPerson ? "whitespace-nowrap" : "pl-4 whitespace-nowrap"}>
                  {formatRange(r.start_date, r.end_date)}
                  {r.note ? <p className="max-w-64 truncate text-xs text-muted-foreground" title={r.note}>{r.note}</p> : null}
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <OptionBadge option={TIME_OFF_TYPE.get(r.type)} />
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.days}</TableCell>
                <TableCell>
                  <OptionBadge option={TIME_OFF_STATUS.get(r.status)} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    {isAdmin && r.status === "pending" ? (
                      <>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Approve"
                          title="Approve"
                          disabled={busy === r.id}
                          onClick={() => setStatus(r, "approved")}
                          className="text-emerald-700 dark:text-emerald-400"
                        >
                          <Check />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label="Decline"
                          title="Decline"
                          disabled={busy === r.id}
                          onClick={() => setStatus(r, "declined")}
                          className="text-red-600 dark:text-red-400"
                        >
                          <X />
                        </Button>
                      </>
                    ) : null}
                    {isAdmin || canCancel ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="More actions" className="text-muted-foreground">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {isAdmin && r.status !== "approved" ? (
                            <DropdownMenuItem onSelect={() => setStatus(r, "approved")}>
                              <Check /> Approve
                            </DropdownMenuItem>
                          ) : null}
                          {isAdmin && r.status !== "declined" ? (
                            <DropdownMenuItem onSelect={() => setStatus(r, "declined")}>
                              <X /> Decline
                            </DropdownMenuItem>
                          ) : null}
                          {(canCancel || (isAdmin && r.status !== "cancelled")) ? (
                            <DropdownMenuItem onSelect={() => setStatus(r, "cancelled")}>
                              <Ban /> Cancel request
                            </DropdownMenuItem>
                          ) : null}
                          {isAdmin ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(r)}>
                                <Trash2 /> Delete
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete time off?"
        description="This request will be permanently deleted. To keep a record, cancel or decline it instead."
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteTimeOff(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Time off deleted");
        }}
      />
    </div>
  );
}
