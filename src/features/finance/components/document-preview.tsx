import { formatCurrency, formatDate } from "../../shared/format";
import { KIND_LABEL } from "../options";
import { balanceDue } from "../totals";
import type { FinanceDocument, LineItem } from "../types";

/**
 * The document as the client sees it. Also the print layout: the detail page
 * prints only this element (see PrintStyles).
 */
export function DocumentPreview({
  document: doc,
  items,
  from,
  billTo,
}: {
  document: FinanceDocument;
  items: LineItem[];
  from: string;
  billTo: { company: string | null; contact: string | null; email: string | null; address: string | null };
}) {
  const label = KIND_LABEL[doc.kind].one;
  const showBalance = doc.kind === "invoice" && doc.amount_paid > 0;
  return (
    <article
      id="finance-document"
      className="rounded-xl border bg-card p-6 text-sm text-card-foreground sm:p-10 print:rounded-none print:border-0 print:p-0"
    >
      <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{doc.number}</p>
        </div>
        <div className="sm:text-right">
          <p className="font-semibold">{from}</p>
        </div>
      </header>

      <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="text-xs text-muted-foreground">{doc.kind === "invoice" ? "Bill to" : "Prepared for"}</p>
          {billTo.company || billTo.contact ? (
            <div className="mt-1 space-y-0.5">
              {billTo.company ? <p className="font-medium">{billTo.company}</p> : null}
              {billTo.contact ? <p>{billTo.contact}</p> : null}
              {billTo.email ? <p className="text-muted-foreground">{billTo.email}</p> : null}
              {billTo.address ? <p className="whitespace-pre-line text-muted-foreground">{billTo.address}</p> : null}
            </div>
          ) : (
            <p className="mt-1 text-muted-foreground">No client selected</p>
          )}
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 self-start">
          <dt className="text-muted-foreground">Issue date</dt>
          <dd className="text-right tabular-nums">{formatDate(doc.issue_date)}</dd>
          <dt className="text-muted-foreground">{doc.kind === "invoice" ? "Due date" : "Valid until"}</dt>
          <dd className="text-right tabular-nums">{formatDate(doc.due_date)}</dd>
          {doc.kind === "invoice" ? (
            <>
              <dt className="text-muted-foreground">Amount due</dt>
              <dd className="text-right font-semibold tabular-nums">
                {formatCurrency(doc.status === "void" ? 0 : balanceDue(doc))}
              </dd>
            </>
          ) : null}
        </dl>
      </div>

      <table className="mt-8 w-full border-collapse">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Description</th>
            <th className="w-16 px-3 py-2 text-right font-medium">Qty</th>
            <th className="hidden w-28 px-3 py-2 text-right font-medium sm:table-cell print:table-cell">Unit price</th>
            <th className="hidden w-16 px-3 py-2 text-right font-medium sm:table-cell print:table-cell">Tax</th>
            <th className="w-28 py-2 pl-3 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b align-top last:border-b-0">
              <td className="py-3 pr-3 whitespace-pre-line">{item.description}</td>
              <td className="px-3 py-3 text-right tabular-nums">{Number(item.quantity.toFixed(3))}</td>
              <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell print:table-cell">
                {formatCurrency(item.unit_price)}
              </td>
              <td className="hidden px-3 py-3 text-right text-muted-foreground tabular-nums sm:table-cell print:table-cell">
                {item.tax_rate ? `${item.tax_rate}%` : "—"}
              </td>
              <td className="py-3 pl-3 text-right tabular-nums">{formatCurrency(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-4 ml-auto grid w-full max-w-64 gap-1.5 border-t pt-4">
        <Row label="Subtotal" value={formatCurrency(doc.subtotal)} />
        {doc.tax_total ? <Row label="Tax" value={formatCurrency(doc.tax_total)} /> : null}
        {doc.discount ? <Row label="Discount" value={`−${formatCurrency(doc.discount)}`} /> : null}
        <Row label="Total" value={formatCurrency(doc.total)} strong />
        {showBalance ? (
          <>
            <Row label="Paid" value={`−${formatCurrency(doc.amount_paid)}`} />
            <Row label="Balance due" value={formatCurrency(balanceDue(doc))} strong />
          </>
        ) : null}
      </dl>

      {doc.notes || doc.terms ? (
        <footer className="mt-10 grid gap-6 border-t pt-6 sm:grid-cols-2">
          {doc.notes ? (
            <div>
              <p className="text-xs text-muted-foreground">Notes</p>
              <p className="mt-1 whitespace-pre-line">{doc.notes}</p>
            </div>
          ) : null}
          {doc.terms ? (
            <div>
              <p className="text-xs text-muted-foreground">Terms</p>
              <p className="mt-1 whitespace-pre-line">{doc.terms}</p>
            </div>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between font-semibold" : "flex justify-between"}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

/** Print only the document, without the app shell. */
export function PrintStyles() {
  return (
    <style>{`@media print {
  @page { margin: 16mm; }
  body * { visibility: hidden !important; }
  #finance-document, #finance-document * { visibility: visible !important; }
  #finance-document { position: absolute; inset: 0 auto auto 0; width: 100%; color: #000; background: #fff; }
}`}</style>
  );
}
