import type { Metadata } from "next";

import { DocumentEditPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "Edit estimate" };

export default function Page({ params }: PageProps<"/finance/estimates/[id]/edit">) {
  return <DocumentEditPage kind="estimate" params={params} />;
}
