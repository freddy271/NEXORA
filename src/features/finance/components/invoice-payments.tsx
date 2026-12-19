"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { formatCurrency, formatDate } from "../../shared/format";
import { deletePayment } from "../actions";
import { PAYMENT_METHOD } from "../options";
import type { Payment } from "../types";

export function InvoicePayments({ payments, canEdit }: { payments: Payment[]; canEdit: boolean }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<Payment | null>(null);
  if (!payments.length) {
    return (
      <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No payments recorded yet.
      </p>
    );
  }
  return (
    <>
      <ul className="divide-y rounded-xl border bg-card">
        {payments.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium tabular-nums">{formatCurrency(p.amount)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(p.received_on)} · {PAYMENT_METHOD.get(p.method).label}
                {p.reference ? ` · ${p.reference}` : ""}
              </p>
            </div>
            {canEdit ? (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                aria-label="Delete payment"
                onClick={() => setDeleting(p)}
              >
                <Trash2 />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete payment?"
        description={`The payment of ${formatCurrency(deleting?.amount ?? 0)} will be deleted and the invoice balance updated.`}
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deletePayment(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Payment deleted");
          router.refresh();
        }}
      />
    </>
  );
}
