import type { Metadata } from "next";

import { PaymentsView } from "@/features/finance/components/payments-view";
import { getInvoiceNumbers, listOpenInvoices, listPayments } from "@/features/finance/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage() {
  const ctx = await getModuleContext();
  const [payments, openInvoices, lookups] = await Promise.all([
    listPayments(ctx),
    listOpenInvoices(ctx),
    getLookups(ctx),
  ]);
  const numbers = await getInvoiceNumbers(ctx, [
    ...new Set(payments.flatMap((p) => (p.invoice_id ? [p.invoice_id] : []))),
  ]);
  return (
    <PaymentsView
      payments={payments}
      invoiceNumbers={Object.fromEntries(numbers)}
      openInvoices={openInvoices}
      lookups={lookups}
      canEdit={canWrite(ctx.role)}
    />
  );
}
