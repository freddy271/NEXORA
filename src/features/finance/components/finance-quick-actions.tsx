"use client";

import { CircleDollarSign, FileText, Plus, Receipt } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { Lookups } from "../../shared/types";
import type { OpenInvoiceRef } from "../types";
import { ExpenseFormDialog } from "./expense-form-dialog";
import { PaymentFormDialog } from "./payment-form-dialog";

/** "New" menu on the Finance overview. Invoices and estimates need a paid plan. */
export function FinanceQuickActions({
  lookups,
  openInvoices,
  canUseInvoices,
}: {
  lookups: Lookups;
  openInvoices: OpenInvoiceRef[];
  canUseInvoices: boolean;
}) {
  const [dialog, setDialog] = useState<"expense" | "payment" | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>
            <Plus /> New
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canUseInvoices ? (
            <>
              <DropdownMenuItem asChild>
                <Link href="/finance/invoices/new">
                  <FileText /> Invoice
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/finance/estimates/new">
                  <FileText /> Estimate
                </Link>
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuItem onSelect={() => setDialog("payment")}>
            <CircleDollarSign /> Payment received
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("expense")}>
            <Receipt /> Expense
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ExpenseFormDialog
        open={dialog === "expense"}
        onOpenChange={(o) => setDialog(o ? "expense" : null)}
        lookups={lookups}
      />
      <PaymentFormDialog
        open={dialog === "payment"}
        onOpenChange={(o) => setDialog(o ? "payment" : null)}
        invoices={openInvoices}
        lookups={lookups}
      />
    </>
  );
}
