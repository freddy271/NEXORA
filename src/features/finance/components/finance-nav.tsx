"use client";

import { CreditCard, FileCheck2, FileText, LayoutGrid, Receipt } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const TABS = [
  { href: "/finance", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/finance/invoices", label: "Invoices", icon: FileText },
  { href: "/finance/estimates", label: "Estimates", icon: FileCheck2 },
  { href: "/finance/payments", label: "Payments", icon: CreditCard },
  { href: "/finance/expenses", label: "Expenses", icon: Receipt },
] as const;

export function FinanceNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Finance sections" className="-mx-1 overflow-x-auto print:hidden">
      <div className="flex w-max gap-0.5 border-b px-1">
        {TABS.map((t) => {
          const active = "exact" in t ? pathname === t.href : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex h-9 items-center gap-1.5 px-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                active &&
                  "text-foreground after:absolute after:inset-x-1.5 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
