import "server-only";

import type { ModuleContext } from "../shared/context";
import { withStock } from "./stock";
import type { InventoryLocation, Product, StockLevel, StockMovement } from "./types";

const PRODUCT_COLUMNS =
  "id, workspace_id, supplier_id, sku, name, description, category, unit, cost_price, sale_price, reorder_point, reorder_quantity, is_active, created_at, updated_at";
const MOVEMENT_COLUMNS =
  "id, workspace_id, product_id, location_id, to_location_id, type, quantity, unit_cost, reference, note, occurred_at, created_by";

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Failed to load ${what}: ${result.error.message}`);
  return result.data as T;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function normalizeProduct(p: Product): Product {
  return {
    ...p,
    cost_price: Number(p.cost_price),
    sale_price: num(p.sale_price),
    reorder_point: num(p.reorder_point),
    reorder_quantity: num(p.reorder_quantity),
  };
}

export async function listProducts({ supabase, workspaceId }: ModuleContext, { supplierId }: { supplierId?: string } = {}) {
  let q = supabase.from("products").select(PRODUCT_COLUMNS).eq("workspace_id", workspaceId);
  if (supplierId) q = q.eq("supplier_id", supplierId);
  const res = await q.order("name").limit(5000);
  return ((must(res, "products") ?? []) as Product[]).map(normalizeProduct);
}

export async function getProduct({ supabase, workspaceId }: ModuleContext, id: string) {
  const res = await supabase.from("products").select(PRODUCT_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  const p = must(res, "product") as Product | null;
  return p ? normalizeProduct(p) : null;
}

export async function listLocations({ supabase, workspaceId }: ModuleContext) {
  const res = await supabase
    .from("inventory_locations")
    .select("id, workspace_id, name, address, is_default")
    .eq("workspace_id", workspaceId)
    .order("is_default", { ascending: false })
    .order("name");
  return (must(res, "locations") ?? []) as InventoryLocation[];
}

export async function listStockLevels({ supabase, workspaceId }: ModuleContext, { productId }: { productId?: string } = {}) {
  let q = supabase.from("product_stock").select("product_id, location_id, quantity").eq("workspace_id", workspaceId);
  if (productId) q = q.eq("product_id", productId);
  const res = await q.limit(20_000);
  return ((must(res, "stock levels") ?? []) as StockLevel[]).map((l) => ({ ...l, quantity: Number(l.quantity) }));
}

export async function listMovements(
  { supabase, workspaceId }: ModuleContext,
  { productId, limit = 200 }: { productId?: string; limit?: number } = {},
) {
  let q = supabase.from("stock_movements").select(MOVEMENT_COLUMNS).eq("workspace_id", workspaceId);
  if (productId) q = q.eq("product_id", productId);
  const res = await q.order("occurred_at", { ascending: false }).limit(limit);
  return ((must(res, "stock movements") ?? []) as StockMovement[]).map((m) => ({
    ...m,
    quantity: Number(m.quantity),
    unit_cost: num(m.unit_cost),
  }));
}

/** Products with stock totals; used by the inventory page and dashboard. */
export async function listProductsWithStock(ctx: ModuleContext) {
  const [products, levels] = await Promise.all([listProducts(ctx), listStockLevels(ctx)]);
  return withStock(products, levels);
}
