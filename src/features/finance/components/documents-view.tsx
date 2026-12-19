"use client";

import { FileCheck2, FileText, Plus, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { EmptyState } from "../../shared/components/empty-state";
import { formatCurrency, formatDate } from "../../shared/format";
import type { Lookups } from "../../shared/types";
import { KIND_LABEL, type DocumentKind } from "../options";
import { balanceDue, isOverdue, localToday } from "../totals";
import type { FinanceDocument } from "../types";
import { DocumentStatusBadge } from "./status-badge";
import { SummaryStrip } from "./summary-strip";

type Filter = { value: string; label: string; match: (d: FinanceDocument, today: string) => boolean };

const INVOICE_FILTERS: Filter[] = [
  { value: "all", label: "All", match: () => true },
  { value: "draft", label: "Drafts", match: (d) => d.status === "draft" },
  { value: "open", label: "Unpaid", match: (d) => d.status === "sent" || d.status === "partial" },
  { value: "overdue", label: "Overdue", match: (d, t) => isOverdue(d, t) },
  { value: "paid", label: "Paid", match: (d) => d.status === "paid" },
  { value: "void", label: "Void", match: (d) => d.status === "void" },
];

const ESTIMATE_FILTERS: Filter[] = [
  { value: "all", label: "All", match: () => true },
  { value: "draft", label: "Drafts", match: (d) => d.status === "draft" },
  { value: "sent", label: "Awaiting reply", match: (d) => d.status === "sent" },
  { value: "accepted", label: "Accepted", match: (d) => d.status === "accepted" },
  { value: "closed", label: "Closed", match: (d) => d.status === "declined" || d.status === "invoiced" },
];

export function DocumentsView({
  kind,
  documents,
  lookups,
  canEdit,
}: {
  kind: DocumentKind;
  documents: FinanceDocument[];
  lookups: Lookups;
  canEdit: boolean;
}) {
  const router = useRouter();
  const labels = KIND_LABEL[kind];
  const filters = kind === "invoice" ? INVOICE_FILTERS : ESTIMATE_FILTERS;
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const today = localToday();
  const companies = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c.name])), [lookups.companies]);
  const active = filters.find((f) => f.value === filter) ?? filters[0]!;

  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      documents.filter(
        (d) =>
          active.match(d, today) &&
          (!q ||
            [d.number, d.company_id && companies.get(d.company_id), d.notes].some(
              (v) => typeof v === "string" && v.toLowerCase().includes(q),
            )),
      ),
    [documents, active, today, q, companies],
  );

  const summary = useMemo(() => {
    if (kind === "invoice") {
      const open = documents.filter((d) => d.status === "sent" || d.status === "partial");
      const overdue = open.filter((d) => isOverdue(d, today));
      const month = today.slice(0, 7);
      const paidThisMonth = documents.filter((d) => d.status === "paid" && d.paid_at?.startsWith(month));
      return [
        {
          label: "Outstanding",
          value: formatCurrency(open.reduce((s, d) => s + balanceDue(d), 0)),
          hint: `${open.length} unpaid`,
        },
        {
          label: "Overdue",
          value: formatCurrency(overdue.reduce((s, d) => s + balanceDue(d), 0)),
          hint: `${overdue.length} ${overdue.length === 1 ? "invoice" : "invoices"}`,
          tone: overdue.length ? ("warn" as const) : undefined,
        },
        {
          label: "Paid this month",
          value: formatCurrency(paidThisMonth.reduce((s, d) => s + d.total, 0)),
          hint: `${paidThisMonth.length} invoices`,
        },
        { label: "Drafts", value: documents.filter((d) => d.status === "draft").length, hint: "Not sent yet" },
      ];
    }
    const sent = documents.filter((d) => d.status === "sent");
    const accepted = documents.filter((d) => d.status === "accepted" || d.status === "invoiced");
    const decided = documents.filter((d) => ["accepted", "invoiced", "declined"].includes(d.status));
    return [
      {
        label: "Awaiting reply",
        value: formatCurrency(sent.reduce((s, d) => s + d.total, 0)),
        hint: `${sent.length} sent`,
      },
      {
        label: "Accepted",
        value: formatCurrency(accepted.reduce((s, d) => s + d.total, 0)),
        hint: `${accepted.length} estimates`,
      },
      {
        label: "Win rate",
        value: decided.length ? `${Math.round((accepted.length / decided.length) * 100)}%` : "—",
        hint: decided.length ? `of ${decided.length} decided` : "No replies yet",
      },
      { label: "Drafts", value: documents.filter((d) => d.status === "draft").length, hint: "Not sent yet" },
    ];
  }, [documents, kind, today]);

  const Icon = kind === "invoice" ? FileText : FileCheck2;
  const newButton = canEdit ? (
    <Button asChild>
      <Link href={`${labels.path}/new`}>
        <Plus /> New {labels.one.toLowerCase()}
      </Link>
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      {documents.length ? <SummaryStrip items={summary} /> : null}

      <div className="flex flex-wrap items-center gap-2">
        <div
          className="flex flex-wrap rounded-lg border p-0.5"
          role="tablist"
          aria-label={`Filter ${labels.many.toLowerCase()}`}
        >
          {filters.map((f) => (
            <button
              key={f.value}
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                filter === f.value && "bg-muted text-foreground",
              )}
            >
              {f.label}
              <span className="text-xs tabular-nums opacity-70">
                {documents.filter((d) => f.match(d, today)).length}
              </span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search number or client"
              aria-label={`Search ${labels.many.toLowerCase()}`}
              className="pl-8"
            />
          </div>
          {newButton}
        </div>
      </div>

      {documents.length === 0 ? (
        <EmptyState
          icon={Icon}
          title={`No ${labels.many.toLowerCase()} yet`}
          description={
            kind === "invoice"
              ? "Bill clients from your CRM, record payments as they arrive and see what is overdue at a glance."
              : "Quote work before it starts. Accepted estimates turn into invoices in one click."
          }
          action={newButton}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          compact
          title={`No matching ${labels.many.toLowerCase()}`}
          description="Try another filter or search."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Number</TableHead>
                <TableHead>Client</TableHead>
                <TableHead className="hidden md:table-cell">Issued</TableHead>
                <TableHead className="hidden md:table-cell">{kind === "invoice" ? "Due" : "Valid until"}</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                {kind === "invoice" ? (
                  <TableHead className="hidden pr-4 text-right sm:table-cell">Balance</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((d) => {
                const href = `${labels.path}/${d.id}`;
                const overdue = isOverdue(d, today);
                return (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => router.push(href)}>
                    <TableCell className="pl-4">
                      <Link
                        href={href}
                        className="font-medium tabular-nums hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {d.number}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-56 truncate">
                      {d.company_id && companies.get(d.company_id) ? (
                        companies.get(d.company_id)
                      ) : (
                        <span className="text-muted-foreground">No client</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                      {formatDate(d.issue_date, "MMM d, yyyy")}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "hidden tabular-nums md:table-cell",
                        overdue ? "text-red-600 dark:text-red-400" : "text-muted-foreground",
                      )}
                    >
                      {formatDate(d.due_date, "MMM d, yyyy")}
                    </TableCell>
                    <TableCell>
                      <DocumentStatusBadge doc={d} today={today} />
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatCurrency(d.total)}</TableCell>
                    {kind === "invoice" ? (
                      <TableCell className="hidden pr-4 text-right text-muted-foreground tabular-nums sm:table-cell">
                        {d.status === "void" || d.status === "draft" ? "—" : formatCurrency(balanceDue(d))}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
