import type { Metadata } from "next";

import { DocumentNewPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "New invoice" };

export default function Page({ searchParams }: PageProps<"/finance/invoices/new">) {
  return (
    <DocumentNewPage kind="invoice" searchParams={searchParams as Promise<{ company?: string; project?: string }>} />
  );
}
