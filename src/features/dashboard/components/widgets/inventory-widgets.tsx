import { AlertTriangle, PackageX } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { StockStatusBadge } from "../../../inventory/components/stock-status-badge";
import { formatQty } from "../../../inventory/stock";
import { formatCurrency, formatNumber } from "../../../shared/format";
import type { DashboardData } from "../../types";
import { WidgetEmpty } from "../widget-card";

type Inventory = NonNullable<DashboardData["inventory"]>;

export function InventoryOverviewWidget({ data }: { data: Inventory }) {
  if (!data.active) {
    return (
      <WidgetEmpty
        action={
          <Link href="/inventory" className="text-xs font-medium text-foreground hover:underline">
            Add a product
          </Link>
        }
      >
        No products yet.
      </WidgetEmpty>
    );
  }
  return (
    <div className="flex h-full flex-col gap-4">
      <div>
        <p className="text-xs text-muted-foreground">Stock value at cost</p>
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatCurrency(data.value, "USD", data.value >= 100_000)}</p>
        <p className="text-xs text-muted-foreground">{formatNumber(data.active)} active products</p>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2">
        <Link
          href="/inventory?filter=reorder"
          className="rounded-lg border p-3 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <AlertTriangle className="size-3.5" /> Low
          </span>
          <span className={cn("mt-1 block text-xl font-semibold tabular-nums", data.low && "text-amber-700 dark:text-amber-400")}>
            {data.low}
          </span>
        </Link>
        <Link
          href="/inventory?filter=reorder"
          className="rounded-lg border p-3 transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <PackageX className="size-3.5" /> Out
          </span>
          <span className={cn("mt-1 block text-xl font-semibold tabular-nums", data.out && "text-red-600 dark:text-red-400")}>
            {data.out}
          </span>
        </Link>
      </div>
    </div>
  );
}

export function LowStockWidget({ data }: { data: Inventory }) {
  if (!data.reorder.length) {
    return (
      <WidgetEmpty>
        {data.active ? "Everything is above its reorder point." : "Products that need reordering show up here."}
      </WidgetEmpty>
    );
  }
  return (
    <ul className="-mx-2 flex flex-col">
      {data.reorder.map((p) => (
        <li key={p.id}>
          <Link href={`/inventory/products/${p.id}`} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/40">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{p.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {formatQty(p.onHand, p.unit)} on hand
                {p.reorderPoint !== null ? ` · reorder at ${formatQty(p.reorderPoint)}` : ""}
              </span>
            </span>
            <StockStatusBadge status={p.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
