import type { Metadata } from "next";

import { DocumentDetailPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "Estimate" };

export default function Page({ params }: PageProps<"/finance/estimates/[id]">) {
  return <DocumentDetailPage kind="estimate" params={params} />;
}
