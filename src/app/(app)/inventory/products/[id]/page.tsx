import { ArrowLeft, Barcode, Building2, FileText, Package, Ruler, Tag } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PlanGate } from "@/components/billing/plan-gate";
import { PageSkeleton } from "@/components/shell/app-shell-skeleton";
import { PageContainer } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { findNavItem } from "@/config/navigation";
import { MovementsTable } from "@/features/inventory/components/movements-table";
import { ProductDetailActions } from "@/features/inventory/components/product-detail-actions";
import { StockStatusBadge } from "@/features/inventory/components/stock-status-badge";
import { getProduct, listLocations, listMovements, listProducts, listStockLevels } from "@/features/inventory/queries";
import { formatQty, suggestedReorderQty, withStock } from "@/features/inventory/stock";
import { DetailItem, DetailList, Section, Stat } from "@/features/shared/components/detail";
import { EmptyState } from "@/features/shared/components/empty-state";
import { canWrite, getModuleContext } from "@/features/shared/context";
import { formatCurrency } from "@/features/shared/format";
import { getLookups } from "@/features/shared/lookups";
import { idSchema } from "@/features/shared/validation";
import { cn } from "@/lib/utils";

const item = findNavItem("/inventory");

export const metadata: Metadata = { title: "Product" };

export default function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PlanGate feature="inventory" page={{ title: item.title, description: item.description }}>
        <ProductContent params={params} />
      </PlanGate>
    </Suspense>
  );
}

async function ProductContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();

  const ctx = await getModuleContext();
  const raw = await getProduct(ctx, id);
  if (!raw) notFound();

  const [levels, locations, movements, lookups, allProducts] = await Promise.all([
    listStockLevels(ctx, { productId: id }),
    listLocations(ctx),
    listMovements(ctx, { productId: id, limit: 500 }),
    getLookups(ctx),
    listProducts(ctx),
  ]);
  const [product] = withStock([raw], levels);
  if (!product) notFound();

  const categories = [...new Set(allProducts.map((p) => p.category).filter((c): c is string => Boolean(c)))].sort();
  const supplier = product.supplier_id ? lookups.companies.find((c) => c.id === product.supplier_id) : undefined;
  const editable = canWrite(ctx.role);
  const reorderQty = suggestedReorderQty(product);
  const margin =
    product.sale_price && product.sale_price > 0
      ? Math.round(((product.sale_price - product.cost_price) / product.sale_price) * 1000) / 10
      : null;

  return (
    <PageContainer className="max-w-7xl">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" size="sm" asChild className="-ml-2 w-fit text-muted-foreground">
          <Link href="/inventory">
            <ArrowLeft /> Inventory
          </Link>
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border bg-muted/50 text-muted-foreground">
            <Package className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight">{product.name}</h1>
              <StockStatusBadge status={product.status} active={product.is_active} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[product.sku, product.category].filter(Boolean).join(" · ") || "No SKU or category"}
            </p>
          </div>
          {editable ? (
            <div className="flex flex-wrap gap-2">
              <ProductDetailActions product={product} locations={locations} companies={lookups.companies} categories={categories} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="On hand"
          value={
            <span
              className={cn(
                product.status === "low" && "text-amber-700 dark:text-amber-400",
                product.status === "out" && "text-red-600 dark:text-red-400",
              )}
            >
              {formatQty(product.onHand, product.unit)}
            </span>
          }
          hint={product.reorder_point === null ? "No reorder point set" : `Reorder at ${formatQty(product.reorder_point)}`}
        />
        <Stat label="Stock value" value={formatCurrency(product.value)} hint={`${formatCurrency(product.cost_price)} per ${product.unit}`} />
        <Stat
          label="Sale price"
          value={product.sale_price === null ? "—" : formatCurrency(product.sale_price)}
          hint={margin === null ? "No sale price" : `${margin}% margin`}
        />
        <Stat
          label="Suggested order"
          value={reorderQty === null ? "—" : formatQty(reorderQty, product.unit)}
          hint={supplier ? `From ${supplier.name}` : "No supplier set"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="flex flex-col gap-6">
          <Section title="Stock by location" count={locations.length}>
            <ul className="divide-y rounded-xl border bg-card text-sm">
              {locations.map((l) => {
                const qty = product.byLocation[l.id] ?? 0;
                return (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="truncate">{l.name}</span>
                    <span className={cn("tabular-nums", qty === 0 && "text-muted-foreground")}>{formatQty(qty, product.unit)}</span>
                  </li>
                );
              })}
            </ul>
          </Section>
          <DetailList>
            <DetailItem icon={Barcode} label="SKU">
              {product.sku}
            </DetailItem>
            <DetailItem icon={Tag} label="Category">
              {product.category}
            </DetailItem>
            <DetailItem icon={Ruler} label="Unit">
              {product.unit}
            </DetailItem>
            <DetailItem icon={Building2} label="Supplier">
              {supplier ? (
                <Link href={`/crm/companies/${supplier.id}`} className="hover:underline">
                  {supplier.name}
                </Link>
              ) : null}
            </DetailItem>
            <DetailItem icon={FileText} label="Description">
              {product.description ? <span className="whitespace-pre-wrap">{product.description}</span> : null}
            </DetailItem>
          </DetailList>
        </aside>

        <Section title="Stock history" count={movements.length}>
          {movements.length ? (
            <MovementsTable
              movements={movements}
              products={new Map([[product.id, product]])}
              locations={new Map(locations.map((l) => [l.id, l]))}
              members={new Map(lookups.members.map((m) => [m.user_id, m]))}
              showProduct={false}
            />
          ) : (
            <EmptyState
              icon={Package}
              compact
              title="No stock recorded yet"
              description={editable ? "Receive stock to start tracking this product." : "Nothing has been received or issued yet."}
            />
          )}
        </Section>
      </div>
    </PageContainer>
  );
}
