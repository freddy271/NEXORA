import type { Metadata } from "next";

import { DocumentDetailPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "Invoice" };

export default function Page({ params }: PageProps<"/finance/invoices/[id]">) {
  return <DocumentDetailPage kind="invoice" params={params} />;
}
