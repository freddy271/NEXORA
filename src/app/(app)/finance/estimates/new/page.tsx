import type { Metadata } from "next";

import { DocumentNewPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "New estimate" };

export default function Page({ searchParams }: PageProps<"/finance/estimates/new">) {
  return (
    <DocumentNewPage kind="estimate" searchParams={searchParams as Promise<{ company?: string; project?: string }>} />
  );
}
