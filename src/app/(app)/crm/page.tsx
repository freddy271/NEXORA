import type { Metadata } from "next";

import { PlanGate } from "@/components/billing/plan-gate";
import { ModuleEmptyState } from "@/components/module-empty-state";
import { findNavItem } from "@/config/navigation";

const item = findNavItem("/crm");

export const metadata: Metadata = { title: item.title };

export default function Page() {
  return (
    <PlanGate feature="crm" page={{ title: item.title, description: item.description }}>
      <ModuleEmptyState item={item} />
    </PlanGate>
  );
}
