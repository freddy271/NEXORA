"use client";

import {
  Ban,
  Check,
  CircleDollarSign,
  FileOutput,
  MoreHorizontal,
  Pencil,
  Printer,
  RotateCcw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { ActionResult } from "../../shared/action-result";
import { ConfirmDelete } from "../../shared/components/confirm-delete";
import type { Lookups } from "../../shared/types";
import { convertEstimate, deleteDocument, setEstimateStatus, setInvoiceStatus } from "../actions";
import { KIND_LABEL } from "../options";
import { balanceDue } from "../totals";
import type { FinanceDocument } from "../types";
import { PaymentFormDialog } from "./payment-form-dialog";

export function DocumentActions({
  document: doc,
  lookups,
  canEdit,
  canUseInvoices,
  hasPayments,
  convertedInvoiceId,
}: {
  document: FinanceDocument;
  lookups: Lookups;
  canEdit: boolean;
  /** Plan includes invoices (editing, status changes). */
  canUseInvoices: boolean;
  hasPayments: boolean;
  convertedInvoiceId: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [paying, setPaying] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "void" | null>(null);
  const labels = KIND_LABEL[doc.kind];
  const editable = canEdit && canUseInvoices;

  function run<T>(action: () => Promise<ActionResult<T>>, success: string, after?: (data: T) => void) {
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(success);
        if (after) after(result.data);
        else router.refresh();
      } catch {
        toast.error("Something went wrong. Check your connection and try again.");
      }
    });
  }

  const print = (
    <Button variant="outline" onClick={() => window.print()}>
      <Printer /> Print or save PDF
    </Button>
  );
  if (!canEdit) return print;

  const isInvoice = doc.kind === "invoice";
  const open = isInvoice && (doc.status === "sent" || doc.status === "partial");

  let primary: React.ReactNode = null;
  if (isInvoice && doc.status === "draft" && editable) {
    primary = (
      <Button
        disabled={pending}
        onClick={() => run(() => setInvoiceStatus({ id: doc.id, status: "sent" }), "Marked as sent")}
      >
        <Send /> Mark as sent
      </Button>
    );
  } else if (open) {
    primary = (
      <Button onClick={() => setPaying(true)}>
        <CircleDollarSign /> Record payment
      </Button>
    );
  } else if (!isInvoice && editable) {
    if (doc.status === "draft") {
      primary = (
        <Button
          disabled={pending}
          onClick={() => run(() => setEstimateStatus({ id: doc.id, status: "sent" }), "Marked as sent")}
        >
          <Send /> Mark as sent
        </Button>
      );
    } else if (doc.status === "sent" || doc.status === "accepted") {
      primary = (
        <Button
          disabled={pending}
          onClick={() =>
            run(
              () => convertEstimate(doc.id),
              "Invoice created",
              (data) => {
                router.push(`/finance/invoices/${data.id}`);
              },
            )
          }
        >
          <FileOutput /> Convert to invoice
        </Button>
      );
    } else if (doc.status === "invoiced" && convertedInvoiceId) {
      primary = (
        <Button variant="outline" asChild>
          <Link href={`/finance/invoices/${convertedInvoiceId}`}>
            <FileOutput /> View invoice
          </Link>
        </Button>
      );
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      {editable && doc.status !== "void" && doc.status !== "invoiced" ? (
        <Button variant="outline" asChild>
          <Link href={`${labels.path}/${doc.id}/edit`}>
            <Pencil /> Edit
          </Link>
        </Button>
      ) : null}
      {print}
      {primary}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="More actions" disabled={pending}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {isInvoice && editable && doc.status === "sent" && !hasPayments ? (
            <DropdownMenuItem
              onSelect={() => run(() => setInvoiceStatus({ id: doc.id, status: "draft" }), "Moved back to draft")}
            >
              <RotateCcw /> Move back to draft
            </DropdownMenuItem>
          ) : null}
          {isInvoice && editable && doc.status === "void" ? (
            <DropdownMenuItem
              onSelect={() => run(() => setInvoiceStatus({ id: doc.id, status: "draft" }), "Invoice restored as draft")}
            >
              <RotateCcw /> Restore as draft
            </DropdownMenuItem>
          ) : null}
          {isInvoice && editable && doc.status !== "void" && doc.status !== "paid" && !hasPayments ? (
            <DropdownMenuItem onSelect={() => setConfirm("void")}>
              <Ban /> Void invoice
            </DropdownMenuItem>
          ) : null}
          {!isInvoice && editable && doc.status === "sent" ? (
            <>
              <DropdownMenuItem
                onSelect={() => run(() => setEstimateStatus({ id: doc.id, status: "accepted" }), "Marked as accepted")}
              >
                <Check /> Mark as accepted
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => run(() => setEstimateStatus({ id: doc.id, status: "declined" }), "Marked as declined")}
              >
                <X /> Mark as declined
              </DropdownMenuItem>
            </>
          ) : null}
          {!isInvoice &&
          editable &&
          (doc.status === "declined" || doc.status === "accepted" || doc.status === "sent") ? (
            <DropdownMenuItem
              onSelect={() => run(() => setEstimateStatus({ id: doc.id, status: "draft" }), "Moved back to draft")}
            >
              <RotateCcw /> Move back to draft
            </DropdownMenuItem>
          ) : null}
          {!canUseInvoices ? (
            <DropdownMenuItem asChild>
              <Link href="/settings/billing">Upgrade to edit {labels.many.toLowerCase()}</Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm("delete")}>
            <Trash2 /> Delete {labels.one.toLowerCase()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {isInvoice ? (
        <PaymentFormDialog
          open={paying}
          onOpenChange={setPaying}
          lockInvoice
          invoices={[
            {
              id: doc.id,
              number: doc.number,
              company_id: doc.company_id,
              total: doc.total,
              amount_paid: doc.amount_paid,
              due_date: doc.due_date,
            },
          ]}
          lookups={lookups}
          defaults={{ invoice_id: doc.id, company_id: doc.company_id, amount: String(balanceDue(doc)) }}
          onSaved={() => router.refresh()}
        />
      ) : null}

      <ConfirmDelete
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "void" ? `Void ${doc.number}?` : `Delete ${doc.number}?`}
        confirmLabel={confirm === "void" ? "Void invoice" : "Delete"}
        description={
          confirm === "void"
            ? "The invoice is kept for your records but no longer counts as money owed. You can restore it as a draft later."
            : isInvoice && hasPayments
              ? "The invoice and its line items will be permanently deleted. Payments recorded against it are kept as unlinked income."
              : `The ${labels.one.toLowerCase()} and its line items will be permanently deleted.`
        }
        onConfirm={async () => {
          const result =
            confirm === "void"
              ? await setInvoiceStatus({ id: doc.id, status: "void" })
              : await deleteDocument(doc.kind, doc.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          if (confirm === "void") {
            toast.success("Invoice voided");
            router.refresh();
          } else {
            toast.success(`${labels.one} deleted`);
            router.push(labels.path);
          }
        }}
      />
    </div>
  );
}
