import { OptionBadge } from "../../shared/components/option-badge";
import { ESTIMATE_STATUS, INVOICE_STATUS, OVERDUE_OPTION, type EstimateStatus, type InvoiceStatus } from "../options";
import { isOverdue } from "../totals";
import type { FinanceDocument } from "../types";

export function DocumentStatusBadge({
  doc,
  today,
}: {
  doc: Pick<FinanceDocument, "kind" | "status" | "due_date">;
  today?: string;
}) {
  if (isOverdue(doc, today)) return <OptionBadge option={OVERDUE_OPTION} />;
  const option =
    doc.kind === "invoice"
      ? INVOICE_STATUS.get(doc.status as InvoiceStatus)
      : ESTIMATE_STATUS.get(doc.status as EstimateStatus);
  return <OptionBadge option={option} />;
}
