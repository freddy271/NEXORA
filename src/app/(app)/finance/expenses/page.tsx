import type { Metadata } from "next";

import { ExpensesView } from "@/features/finance/components/expenses-view";
import { listExpenses } from "@/features/finance/queries";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { getLookups } from "@/features/shared/lookups";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage() {
  const ctx = await getModuleContext();
  const [expenses, lookups] = await Promise.all([listExpenses(ctx), getLookups(ctx)]);
  return <ExpensesView expenses={expenses} lookups={lookups} canEdit={canWrite(ctx.role)} />;
}
