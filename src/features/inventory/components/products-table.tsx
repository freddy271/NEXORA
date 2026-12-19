"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ClipboardCheck,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { formatCurrency } from "../../shared/format";
import type { StockAction } from "../options";
import { formatQty, needsReorder } from "../stock";
import type { ProductWithStock } from "../types";
import { StockStatusBadge } from "./stock-status-badge";

export interface ProductRowActions {
  onStock: (p: ProductWithStock, action: StockAction) => void;
  onEdit: (p: ProductWithStock) => void;
  onReorder: (p: ProductWithStock) => void;
  onArchive: (p: ProductWithStock) => void;
  onDelete: (p: ProductWithStock) => void;
}

export function ProductMenu({
  product,
  canTransfer,
  actions,
  align = "end",
  trigger,
}: {
  product: ProductWithStock;
  canTransfer: boolean;
  actions: ProductRowActions;
  align?: "start" | "end";
  trigger?: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${product.name}`} className="text-muted-foreground">
            <MoreHorizontal />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        <DropdownMenuItem onSelect={() => actions.onStock(product, "receive")} disabled={!product.is_active}>
          <ArrowDownToLine /> Receive
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onStock(product, "issue")} disabled={!product.is_active || product.onHand <= 0}>
          <ArrowUpFromLine /> Issue
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => actions.onStock(product, "transfer")}
          disabled={!product.is_active || !canTransfer || product.onHand <= 0}
        >
          <ArrowLeftRight /> Transfer
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onStock(product, "count")} disabled={!product.is_active}>
          <ClipboardCheck /> Count
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => actions.onReorder(product)} disabled={!product.is_active}>
          <ListPlus /> Create reorder task
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onEdit(product)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onArchive(product)}>
          {product.is_active ? (
            <>
              <Archive /> Archive
            </>
          ) : (
            <>
              <ArchiveRestore /> Restore
            </>
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(product)}>
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ProductsTable({
  products,
  suppliers,
  canEdit,
  canTransfer,
  actions,
}: {
  products: ProductWithStock[];
  suppliers: Map<string, string>;
  canEdit: boolean;
  canTransfer: boolean;
  actions: ProductRowActions;
}) {
  const router = useRouter();
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Product</TableHead>
            <TableHead className="hidden md:table-cell">Category</TableHead>
            <TableHead className="hidden lg:table-cell">Supplier</TableHead>
            <TableHead className="text-right">On hand</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Reorder at</TableHead>
            <TableHead className="hidden text-right md:table-cell">Value</TableHead>
            <TableHead className="hidden sm:table-cell">Status</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p) => {
            const href = `/inventory/products/${p.id}`;
            return (
              <TableRow key={p.id} className={cn("cursor-pointer", !p.is_active && "opacity-60")} onClick={() => router.push(href)}>
                <TableCell className="pl-4">
                  <div className="min-w-0">
                    <Link href={href} className="block truncate font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                      {p.name}
                    </Link>
                    {p.sku ? <span className="font-mono text-xs text-muted-foreground">{p.sku}</span> : null}
                  </div>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{p.category ?? "—"}</TableCell>
                <TableCell className="hidden lg:table-cell">
                  {p.supplier_id && suppliers.get(p.supplier_id) ? (
                    <Link
                      href={`/crm/companies/${p.supplier_id}`}
                      className="text-muted-foreground hover:text-foreground hover:underline"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {suppliers.get(p.supplier_id)}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-medium tabular-nums",
                    p.is_active && needsReorder(p) && "text-amber-700 dark:text-amber-400",
                    p.is_active && p.status === "out" && "text-red-600 dark:text-red-400",
                  )}
                >
                  {formatQty(p.onHand)} <span className="text-xs font-normal text-muted-foreground">{p.unit}</span>
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {p.reorder_point === null ? "—" : formatQty(p.reorder_point)}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums md:table-cell">{formatCurrency(p.value)}</TableCell>
                <TableCell className="hidden sm:table-cell">
                  <StockStatusBadge status={p.status} active={p.is_active} />
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  {canEdit ? <ProductMenu product={p} canTransfer={canTransfer} actions={actions} /> : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
