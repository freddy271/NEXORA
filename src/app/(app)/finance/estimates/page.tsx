import type { Metadata } from "next";

import { DocumentListPage } from "@/features/finance/components/document-pages";

export const metadata: Metadata = { title: "Estimates" };

export default function Page() {
  return <DocumentListPage kind="estimate" />;
}
