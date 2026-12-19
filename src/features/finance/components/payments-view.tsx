"use client";

import { CreditCard, Plus, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { EmptyState } from "../../shared/components/empty-state";
import { formatCurrency, formatDate } from "../../shared/format";
import type { Lookups } from "../../shared/types";
import { deletePayment } from "../actions";
import { PAYMENT_METHOD } from "../options";
import { localToday } from "../totals";
import type { OpenInvoiceRef, Payment } from "../types";
import { PaymentFormDialog } from "./payment-form-dialog";
import { RowMenu } from "./row-menu";
import { SummaryStrip } from "./summary-strip";

export function PaymentsView({
  payments,
  invoiceNumbers,
  openInvoices,
  lookups,
  canEdit,
}: {
  payments: Payment[];
  invoiceNumbers: Record<string, string>;
  openInvoices: OpenInvoiceRef[];
  lookups: Lookups;
  canEdit: boolean;
}) {
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; item: Payment | null }>({ open: false, item: null });
  const [deleting, setDeleting] = useState<Payment | null>(null);
  const companies = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c.name])), [lookups.companies]);

  const today = localToday();
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const thisMonth = payments.filter((p) => p.received_on.startsWith(month)).reduce((s, p) => s + p.amount, 0);
  const thisYear = payments.filter((p) => p.received_on.startsWith(year)).reduce((s, p) => s + p.amount, 0);
  const unapplied = payments.filter((p) => !p.invoice_id).length;
  const outstanding = openInvoices.reduce((s, i) => s + Math.max(i.total - i.amount_paid, 0), 0);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      payments.filter(
        (p) =>
          !q ||
          [
            p.reference,
            p.notes,
            p.company_id && companies.get(p.company_id),
            p.invoice_id && invoiceNumbers[p.invoice_id],
          ].some((v) => typeof v === "string" && v.toLowerCase().includes(q)),
      ),
    [payments, q, companies, invoiceNumbers],
  );

  const newButton = canEdit ? (
    <Button onClick={() => setDialog({ open: true, item: null })}>
      <Plus /> Record payment
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-4">
      {payments.length ? (
        <SummaryStrip
          items={[
            { label: "Received this month", value: formatCurrency(thisMonth) },
            { label: "Received this year", value: formatCurrency(thisYear) },
            {
              label: "Still owed on invoices",
              value: formatCurrency(outstanding),
              hint: `${openInvoices.length} unpaid`,
            },
            { label: "Not linked to an invoice", value: unapplied, hint: unapplied === 1 ? "payment" : "payments" },
          ]}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 sm:w-72 sm:flex-none">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by client, invoice or reference"
            aria-label="Search payments"
            className="pl-8"
          />
        </div>
        <div className="ml-auto">{newButton}</div>
      </div>

      {payments.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No payments yet"
          description="Record money as it comes in. Payments applied to an invoice mark it paid automatically."
          action={newButton}
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={SearchX} compact title="No matching payments" description="Try a different search." />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Date</TableHead>
                <TableHead>From</TableHead>
                <TableHead className="hidden sm:table-cell">Invoice</TableHead>
                <TableHead className="hidden md:table-cell">Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow
                  key={p.id}
                  className={cn(canEdit && "cursor-pointer")}
                  onClick={() => canEdit && setDialog({ open: true, item: p })}
                >
                  <TableCell className="pl-4 whitespace-nowrap text-muted-foreground tabular-nums">
                    {formatDate(p.received_on, "MMM d, yyyy")}
                  </TableCell>
                  <TableCell className="max-w-64">
                    {p.company_id && companies.get(p.company_id) ? (
                      <Link
                        href={`/crm/companies/${p.company_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="block truncate font-medium hover:underline"
                      >
                        {companies.get(p.company_id)}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Unspecified</span>
                    )}
                    {p.reference ? <p className="truncate text-xs text-muted-foreground">Ref. {p.reference}</p> : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {p.invoice_id && invoiceNumbers[p.invoice_id] ? (
                      <Link
                        href={`/finance/invoices/${p.invoice_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-medium tabular-nums hover:underline"
                      >
                        {invoiceNumbers[p.invoice_id]}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {PAYMENT_METHOD.get(p.method).label}
                  </TableCell>
                  <TableCell className="text-right font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                    +{formatCurrency(p.amount)}
                  </TableCell>
                  <TableCell className="pr-2">
                    {canEdit ? (
                      <RowMenu
                        label={`payment of ${formatCurrency(p.amount)}`}
                        onEdit={() => setDialog({ open: true, item: p })}
                        onDelete={() => setDeleting(p)}
                      />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <PaymentFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((s) => ({ ...s, open }))}
        payment={dialog.item}
        invoices={openInvoices}
        lookups={lookups}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete payment?"
        description={
          <>
            This payment of <span className="font-medium text-foreground">{formatCurrency(deleting?.amount ?? 0)}</span>{" "}
            will be permanently deleted.
            {deleting?.invoice_id ? " Its invoice will show the amount as unpaid again." : ""}
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deletePayment(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Payment deleted");
        }}
      />
    </div>
  );
}
