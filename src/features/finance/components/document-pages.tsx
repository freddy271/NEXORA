import { ArrowLeft, Building2, FileOutput, FolderKanban, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PlanGate } from "@/components/billing/plan-gate";
import { Button } from "@/components/ui/button";
import { hasFeature } from "@/lib/billing/entitlements";
import { getCurrentBilling } from "@/lib/billing/server";

import { DetailItem, DetailList, Section } from "../../shared/components/detail";
import { canWrite, getModuleContext } from "../../shared/context";
import { formatCurrency, formatDate, fullName } from "../../shared/format";
import { getLookups } from "../../shared/lookups";
import { idSchema } from "../../shared/validation";
import { getContact, getCompany } from "../../crm/queries";
import { KIND_LABEL, type DocumentKind } from "../options";
import { getDocument, getInvoiceForEstimate, listDocuments, listPayments } from "../queries";
import { balanceDue } from "../totals";
import { DocumentActions } from "./document-actions";
import { DocumentEditor } from "./document-editor";
import { DocumentPreview, PrintStyles } from "./document-preview";
import { DocumentsView } from "./documents-view";
import { InvoicePayments } from "./invoice-payments";
import { DocumentStatusBadge } from "./status-badge";

/**
 * Shared server pages for invoices and estimates; the route files under
 * /finance/invoices and /finance/estimates pick the kind.
 */

export async function DocumentListPage({ kind }: { kind: DocumentKind }) {
  const ctx = await getModuleContext();
  const [billing, documents, lookups] = await Promise.all([
    getCurrentBilling(),
    listDocuments(ctx, kind),
    getLookups(ctx),
  ]);
  // After a downgrade existing documents stay readable, so only gate an empty list.
  if (!hasFeature(billing.plan, "invoices") && !documents.length) {
    return <PlanGate feature="invoices">{null}</PlanGate>;
  }
  return (
    <DocumentsView
      kind={kind}
      documents={documents}
      lookups={lookups}
      canEdit={canWrite(ctx.role) && hasFeature(billing.plan, "invoices")}
    />
  );
}

export async function DocumentNewPage({
  kind,
  searchParams,
}: {
  kind: DocumentKind;
  searchParams: Promise<{ company?: string; project?: string }>;
}) {
  return (
    <PlanGate feature="invoices">
      <DocumentNewContent kind={kind} searchParams={searchParams} />
    </PlanGate>
  );
}

async function DocumentNewContent({
  kind,
  searchParams,
}: {
  kind: DocumentKind;
  searchParams: Promise<{ company?: string; project?: string }>;
}) {
  const [{ company, project }, ctx] = await Promise.all([searchParams, getModuleContext()]);
  if (!canWrite(ctx.role)) notFound();
  const lookups = await getLookups(ctx);
  const companyId = company && lookups.companies.some((c) => c.id === company) ? company : null;
  const projectId = project && lookups.projects.some((p) => p.id === project) ? project : null;
  return <DocumentEditor kind={kind} lookups={lookups} defaults={{ company_id: companyId, project_id: projectId }} />;
}

export async function DocumentEditPage({ kind, params }: { kind: DocumentKind; params: Promise<{ id: string }> }) {
  return (
    <PlanGate feature="invoices">
      <DocumentEditContent kind={kind} params={params} />
    </PlanGate>
  );
}

async function DocumentEditContent({ kind, params }: { kind: DocumentKind; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) notFound();
  const [found, lookups] = await Promise.all([getDocument(ctx, kind, id), getLookups(ctx)]);
  if (!found) notFound();
  return <DocumentEditor kind={kind} document={found.document} items={found.items} lookups={lookups} />;
}

export async function DocumentDetailPage({ kind, params }: { kind: DocumentKind; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const ctx = await getModuleContext();
  const found = await getDocument(ctx, kind, id);
  if (!found) notFound();
  const { document: doc, items } = found;
  const labels = KIND_LABEL[kind];

  const [billing, lookups, company, contact, payments, convertedInvoice] = await Promise.all([
    getCurrentBilling(),
    getLookups(ctx),
    doc.company_id ? getCompany(ctx, doc.company_id) : null,
    doc.contact_id ? getContact(ctx, doc.contact_id) : null,
    kind === "invoice" ? listPayments(ctx, { invoiceId: doc.id }) : Promise.resolve([]),
    kind === "estimate" ? getInvoiceForEstimate(ctx, doc.id) : Promise.resolve(null),
  ]);
  const project = doc.project_id ? lookups.projects.find((p) => p.id === doc.project_id) : undefined;
  const editable = canWrite(ctx.role);

  return (
    <div className="flex flex-col gap-6">
      <PrintStyles />
      <div className="flex flex-col gap-3 print:hidden">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href={labels.path}>
            <ArrowLeft /> {labels.many}
          </Link>
        </Button>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="truncate text-lg font-semibold tracking-tight tabular-nums">{doc.number}</h2>
            <DocumentStatusBadge doc={doc} />
            <span className="text-sm text-muted-foreground tabular-nums">{formatCurrency(doc.total)}</span>
          </div>
          <DocumentActions
            document={doc}
            lookups={lookups}
            canEdit={editable}
            canUseInvoices={hasFeature(billing.plan, "invoices")}
            hasPayments={payments.length > 0}
            convertedInvoiceId={convertedInvoice?.id ?? null}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <DocumentPreview
          document={doc}
          items={items}
          from={ctx.workspace.name}
          billTo={{
            company: company?.name ?? null,
            contact: contact ? fullName(contact.first_name, contact.last_name) : null,
            email: contact?.email ?? null,
            address: company?.address ?? null,
          }}
        />
        <aside className="flex flex-col gap-6 print:hidden">
          {kind === "invoice" ? (
            <Section title="Payments" count={payments.length}>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-sm">
                <div className="bg-card px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">Paid</p>
                  <p className="font-semibold tabular-nums">{formatCurrency(doc.amount_paid)}</p>
                </div>
                <div className="bg-card px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">Balance due</p>
                  <p className="font-semibold tabular-nums">
                    {formatCurrency(doc.status === "void" ? 0 : balanceDue(doc))}
                  </p>
                </div>
              </div>
              <InvoicePayments payments={payments} canEdit={editable} />
            </Section>
          ) : null}
          <DetailList>
            <DetailItem icon={Building2} label="Client">
              {company ? (
                <Link href={`/crm/companies/${company.id}`} className="hover:underline">
                  {company.name}
                </Link>
              ) : null}
            </DetailItem>
            <DetailItem icon={UserRound} label="Contact">
              {contact ? (
                <Link href={`/crm/contacts/${contact.id}`} className="hover:underline">
                  {fullName(contact.first_name, contact.last_name)}
                </Link>
              ) : null}
            </DetailItem>
            <DetailItem icon={FolderKanban} label="Project">
              {project ? (
                <Link href={`/projects/${project.id}`} className="hover:underline">
                  {project.name}
                </Link>
              ) : null}
            </DetailItem>
            {doc.estimate_id || convertedInvoice ? (
              <DetailItem icon={FileOutput} label={kind === "invoice" ? "Created from" : "Invoiced as"}>
                {kind === "invoice" ? (
                  <Link href={`/finance/estimates/${doc.estimate_id}`} className="hover:underline">
                    View estimate
                  </Link>
                ) : (
                  <Link href={`/finance/invoices/${convertedInvoice!.id}`} className="tabular-nums hover:underline">
                    {convertedInvoice!.number}
                  </Link>
                )}
              </DetailItem>
            ) : null}
          </DetailList>
          <p className="px-1 text-xs text-muted-foreground">
            Created {formatDate(doc.created_at.slice(0, 10))}
            {doc.sent_at ? ` · Sent ${formatDate(doc.sent_at.slice(0, 10))}` : ""}
            {doc.paid_at ? ` · Paid ${formatDate(doc.paid_at.slice(0, 10))}` : ""}
          </p>
        </aside>
      </div>
    </div>
  );
}
