"use client";

import { ArrowLeftRight, Boxes, Building2, MapPin, MoreHorizontal, Pencil, Plus, Search, SearchX, Star, Trash2, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { CompanyFormDialog } from "../../crm/components/company-form-dialog";
import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { Stat } from "../../shared/components/detail";
import { EmptyState } from "../../shared/components/empty-state";
import { OptionSelect } from "../../shared/components/option-select";
import { formatCurrency, formatNumber } from "../../shared/format";
import type { Lookups } from "../../shared/types";
import { deleteLocation } from "../actions";
import { inventoryTotals, needsReorder } from "../stock";
import type { InventoryLocation, ProductWithStock, StockMovement } from "../types";
import { LocationDialog } from "./location-dialog";
import { MovementsTable } from "./movements-table";
import { ProductsTable } from "./products-table";
import { useProductActions } from "./use-product-actions";

export type InventoryTab = "products" | "movements" | "suppliers" | "locations";

export function InventoryView({
  initialTab,
  initialFilter,
  products,
  locations,
  movements,
  lookups,
  canEdit,
  hasCrm,
}: {
  initialTab: InventoryTab;
  initialFilter: "all" | "reorder";
  products: ProductWithStock[];
  locations: InventoryLocation[];
  movements: StockMovement[];
  lookups: Lookups;
  canEdit: boolean;
  /** Suppliers are CRM companies; creating them needs the CRM feature. */
  hasCrm: boolean;
}) {
  const [tab, setTab] = useState<InventoryTab>(initialTab);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [reorderOnly, setReorderOnly] = useState(initialFilter === "reorder");
  const [showArchived, setShowArchived] = useState(false);
  const [locationDialog, setLocationDialog] = useState<{ open: boolean; item: InventoryLocation | null }>({ open: false, item: null });
  const [deletingLocation, setDeletingLocation] = useState<InventoryLocation | null>(null);
  const [supplierDialog, setSupplierDialog] = useState(false);

  const categories = useMemo(
    () => [...new Set(products.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b)),
    [products],
  );
  const { actions, dialogs, openStock, openNew } = useProductActions({
    products,
    locations,
    companies: lookups.companies,
    categories,
  });

  const totals = useMemo(() => inventoryTotals(products), [products]);
  const companyNames = useMemo(() => new Map(lookups.companies.map((c) => [c.id, c.name])), [lookups.companies]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const locationMap = useMemo(() => new Map(locations.map((l) => [l.id, l])), [locations]);
  const memberMap = useMemo(() => new Map(lookups.members.map((m) => [m.user_id, m])), [lookups.members]);

  const q = search.trim().toLowerCase();
  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        if (!showArchived && !p.is_active) return false;
        if (reorderOnly && !needsReorder(p)) return false;
        if (category && p.category !== category) return false;
        if (!q) return true;
        const supplier = p.supplier_id ? companyNames.get(p.supplier_id) : "";
        return [p.name, p.sku, p.category, supplier].filter(Boolean).some((v) => v!.toLowerCase().includes(q));
      }),
    [products, showArchived, reorderOnly, category, q, companyNames],
  );

  const filteredMovements = useMemo(
    () =>
      movements.filter((m) => {
        if (!q) return true;
        const p = productMap.get(m.product_id);
        return [p?.name, p?.sku, m.reference, m.note].filter(Boolean).some((v) => v!.toLowerCase().includes(q));
      }),
    [movements, q, productMap],
  );

  const suppliers = useMemo(() => {
    const stats = new Map<string, { id: string; name: string; products: number; value: number; reorder: number }>();
    for (const p of products) {
      if (!p.supplier_id || !p.is_active) continue;
      const name = companyNames.get(p.supplier_id);
      if (!name) continue;
      const s = stats.get(p.supplier_id) ?? { id: p.supplier_id, name, products: 0, value: 0, reorder: 0 };
      s.products += 1;
      s.value += p.value;
      if (needsReorder(p)) s.reorder += 1;
      stats.set(p.supplier_id, s);
    }
    return [...stats.values()]
      .filter((s) => !q || s.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, companyNames, q]);

  const locationStats = useMemo(() => {
    const stats = new Map<string, { products: number; value: number }>();
    for (const p of products) {
      for (const [locId, qty] of Object.entries(p.byLocation)) {
        if (qty === 0) continue;
        const s = stats.get(locId) ?? { products: 0, value: 0 };
        s.products += 1;
        s.value += qty * p.cost_price;
        stats.set(locId, s);
      }
    }
    return stats;
  }, [products]);

  function changeTab(next: InventoryTab) {
    setTab(next);
    setSearch("");
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("filter");
    window.history.replaceState(null, "", url);
  }

  const tabs = [
    { value: "products" as const, label: "Products", icon: Boxes, count: totals.active },
    { value: "movements" as const, label: "Stock history", icon: ArrowLeftRight, count: undefined },
    { value: "suppliers" as const, label: "Suppliers", icon: Truck, count: suppliers.length },
    { value: "locations" as const, label: "Locations", icon: MapPin, count: locations.length },
  ];

  const newButton =
    tab === "locations" ? (
      <Button onClick={() => setLocationDialog({ open: true, item: null })}>
        <Plus /> New location
      </Button>
    ) : tab === "suppliers" ? (
      hasCrm ? (
        <Button onClick={() => setSupplierDialog(true)}>
          <Plus /> New supplier
        </Button>
      ) : null
    ) : tab === "movements" ? (
      <Button onClick={() => openStock({ action: "receive" })} disabled={!products.some((p) => p.is_active)}>
        <Plus /> Record stock
      </Button>
    ) : (
      <Button onClick={openNew}>
        <Plus /> New product
      </Button>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Inventory value" value={formatCurrency(totals.value)} hint="At cost price" />
        <Stat label="Active products" value={formatNumber(totals.active)} hint={`${categories.length} categories`} />
        <button
          type="button"
          onClick={() => {
            changeTab("products");
            setReorderOnly(true);
          }}
          className="rounded-xl text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&>div]:hover:bg-muted/40"
        >
          <Stat
            label="Low stock"
            value={<span className={cn(totals.low && "text-amber-700 dark:text-amber-400")}>{formatNumber(totals.low)}</span>}
            hint="At or below reorder point"
          />
        </button>
        <Stat
          label="Out of stock"
          value={<span className={cn(totals.out && "text-red-600 dark:text-red-400")}>{formatNumber(totals.out)}</span>}
          hint={`Across ${locations.length} ${locations.length === 1 ? "location" : "locations"}`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-x-auto rounded-lg border p-0.5" role="tablist" aria-label="Inventory sections">
          {tabs.map((t) => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => changeTab(t.value)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                tab === t.value && "bg-muted text-foreground",
              )}
            >
              <t.icon className="size-4" />
              {t.label}
              {t.count !== undefined ? <span className="text-xs tabular-nums opacity-70">{t.count}</span> : null}
            </button>
          ))}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {tab === "products" && categories.length ? (
            <OptionSelect
              className="w-40"
              nullable
              noneLabel="All categories"
              placeholder="All categories"
              value={category}
              onChange={setCategory}
              options={categories.map((c) => ({ value: c, label: c }))}
            />
          ) : null}
          {tab !== "locations" ? (
            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === "suppliers" ? "Search suppliers" : "Search products"}
                aria-label="Search"
                className="pl-8"
              />
            </div>
          ) : null}
          {canEdit ? newButton : null}
        </div>
      </div>

      {tab === "products" ? (
        <>
          {products.length ? (
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Checkbox id="reorder-only" checked={reorderOnly} onCheckedChange={(v) => setReorderOnly(v === true)} />
                <Label htmlFor="reorder-only" className="font-normal">
                  Needs reordering
                  {totals.needsReorder ? <span className="text-muted-foreground tabular-nums"> ({totals.needsReorder})</span> : null}
                </Label>
              </div>
              {products.some((p) => !p.is_active) ? (
                <div className="flex items-center gap-2">
                  <Checkbox id="show-archived" checked={showArchived} onCheckedChange={(v) => setShowArchived(v === true)} />
                  <Label htmlFor="show-archived" className="font-normal">
                    Show archived
                  </Label>
                </div>
              ) : null}
            </div>
          ) : null}
          {products.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="No products yet"
              description="Add the items you buy, make or sell. Track stock per location and get alerted before anything runs out."
              action={canEdit ? newButton : null}
            />
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={SearchX}
              compact
              title={reorderOnly && !q && !category ? "Nothing needs reordering" : "No matching products"}
              description={reorderOnly && !q && !category ? "Every product is above its reorder point." : "Try a different search or filter."}
            />
          ) : (
            <ProductsTable
              products={filteredProducts}
              suppliers={companyNames}
              canEdit={canEdit}
              canTransfer={locations.length > 1}
              actions={actions}
            />
          )}
        </>
      ) : tab === "movements" ? (
        movements.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No stock history yet"
            description="Every delivery, sale, transfer and stock count is recorded here, so you can always see why a number changed."
            action={canEdit && products.length ? newButton : null}
          />
        ) : filteredMovements.length === 0 ? (
          <EmptyState icon={SearchX} compact title="No matching stock history" description="Try a different search." />
        ) : (
          <div className="flex flex-col gap-2">
            <MovementsTable movements={filteredMovements} products={productMap} locations={locationMap} members={memberMap} />
            {movements.length >= 200 ? (
              <p className="text-xs text-muted-foreground">Showing the latest 200 movements. Open a product to see its full history.</p>
            ) : null}
          </div>
        )
      ) : tab === "suppliers" ? (
        suppliers.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={q ? "No matching suppliers" : "No suppliers linked yet"}
            description="Suppliers are companies in your CRM. Pick one as a product's supplier to see what you buy from them here."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Supplier</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Stock value</TableHead>
                  <TableHead className="text-right">To reorder</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="pl-4">
                      <Link href={`/crm/companies/${s.id}`} className="inline-flex items-center gap-2 font-medium hover:underline">
                        <Building2 className="size-4 text-muted-foreground" />
                        {s.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{s.products}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatCurrency(s.value)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", s.reorder && "font-medium text-amber-700 dark:text-amber-400")}>
                      {s.reorder || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )
      ) : locations.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No locations"
          description="Add a warehouse, shop or storage room to start tracking stock."
          action={canEdit ? newButton : null}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Location</TableHead>
                <TableHead className="hidden md:table-cell">Address</TableHead>
                <TableHead className="text-right">Products in stock</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Value</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="pl-4">
                    <span className="inline-flex items-center gap-2 font-medium">
                      {l.name}
                      {l.is_default ? (
                        <span className="inline-flex items-center gap-1 rounded-md border px-1.5 text-xs font-normal text-muted-foreground">
                          <Star className="size-3" /> Default
                        </span>
                      ) : null}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{l.address ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{locationStats.get(l.id)?.products ?? 0}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {formatCurrency(Math.round((locationStats.get(l.id)?.value ?? 0) * 100) / 100)}
                  </TableCell>
                  <TableCell>
                    {canEdit ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${l.name}`} className="text-muted-foreground">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setLocationDialog({ open: true, item: l })}>
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeletingLocation(l)} disabled={l.is_default}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {dialogs}
      <LocationDialog
        open={locationDialog.open}
        onOpenChange={(open) => setLocationDialog((s) => ({ ...s, open }))}
        location={locationDialog.item}
      />
      {hasCrm ? (
        <CompanyFormDialog open={supplierDialog} onOpenChange={setSupplierDialog} lookups={lookups} />
      ) : null}
      <ConfirmDelete
        open={Boolean(deletingLocation)}
        onOpenChange={(o) => !o && setDeletingLocation(null)}
        title="Delete location?"
        description={
          <>
            <span className="font-medium text-foreground">{deletingLocation?.name}</span> will be deleted. Locations with
            stock history can&apos;t be deleted.
          </>
        }
        onConfirm={async () => {
          if (!deletingLocation) return;
          const result = await deleteLocation(deletingLocation.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Location deleted");
        }}
      />
    </div>
  );
}
