import type { Metadata } from "next";

import { ModuleEmptyState } from "@/components/module-empty-state";
import { findNavItem } from "@/config/navigation";

const item = findNavItem("/assistant");

export const metadata: Metadata = { title: item.title };

export default function Page() {
  return <ModuleEmptyState item={item} />;
}
