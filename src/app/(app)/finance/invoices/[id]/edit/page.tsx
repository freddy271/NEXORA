import type { Metadata } from "next";

import { DocumentEditPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "Edit invoice" };

export default function Page({ params }: PageProps<"/finance/invoices/[id]/edit">) {
  return <DocumentEditPage kind="invoice" params={params} />;
}
