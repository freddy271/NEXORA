import { Plus } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { Section } from "../../shared/components/detail";
import { formatCurrency, formatDate } from "../../shared/format";
import { KIND_LABEL } from "../options";
import { balanceDue, localToday } from "../totals";
import type { FinanceDocument, Payment } from "../types";
import { DocumentStatusBadge } from "./status-badge";

/** Invoices, estimates and payments for one CRM company. */
export function CompanyFinancePanel({
  companyId,
  documents,
  payments,
  canCreate,
}: {
  companyId: string;
  documents: FinanceDocument[];
  payments: Payment[];
  canCreate: boolean;
}) {
  if (!documents.length && !payments.length && !canCreate) return null;
  const today = localToday();
  const invoices = documents.filter((d) => d.kind === "invoice");
  const owed = invoices
    .filter((d) => d.status === "sent" || d.status === "partial")
    .reduce((s, d) => s + balanceDue(d), 0);
  const received = payments.reduce((s, p) => s + p.amount, 0);

  return (
    <Section
      title="Billing"
      count={documents.length}
      actions={
        canCreate ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/finance/invoices/new?company=${companyId}`}>
              <Plus /> Invoice
            </Link>
          </Button>
        ) : null
      }
    >
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-sm">
        <div className="bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Owed</p>
          <p className="font-semibold tabular-nums">{formatCurrency(owed)}</p>
        </div>
        <div className="bg-card px-4 py-3">
          <p className="text-xs text-muted-foreground">Received to date</p>
          <p className="font-semibold tabular-nums">{formatCurrency(received)}</p>
        </div>
      </div>
      {documents.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {documents.slice(0, 8).map((d) => (
            <li key={d.id}>
              <Link
                href={`${KIND_LABEL[d.kind].path}/${d.id}`}
                className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/40"
              >
                <span className="w-20 shrink-0 font-medium tabular-nums">{d.number}</span>
                <span className="hidden text-muted-foreground sm:inline">{KIND_LABEL[d.kind].one}</span>
                <span className="flex-1 text-muted-foreground tabular-nums">
                  {formatDate(d.issue_date, "MMM d, yyyy")}
                </span>
                <DocumentStatusBadge doc={d} today={today} />
                <span className="w-24 text-right font-medium tabular-nums">{formatCurrency(d.total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No invoices or estimates for this company yet.
        </p>
      )}
    </Section>
  );
}
