"use server";

import { addDays, format } from "date-fns";
import { revalidatePath } from "next/cache";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkFeature } from "../shared/billing";
import { canWrite, getModuleContext, type ModuleContext } from "../shared/context";
import { idSchema } from "../shared/validation";
import {
  locationInputSchema,
  openingStockSchema,
  productInputSchema,
  stockActionSchema,
  type LocationInput,
  type OpeningStockInput,
  type ProductInput,
  type StockActionInput,
} from "./schema";
import { formatQty, roundQty, suggestedReorderQty } from "./stock";
import type { InventoryLocation, Product } from "./types";

const NO_PERMISSION = "You have view-only access to this workspace.";

function revalidateInventory(productId?: string | null) {
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  if (productId) revalidatePath(`/inventory/products/${productId}`);
}

/** Writer role and the Business plan's "inventory" feature, checked on the server. */
async function inventoryWriter(): Promise<ModuleContext | ActionResult<never>> {
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);
  const locked = await checkFeature("inventory");
  return locked ?? ctx;
}
const isFailure = (v: ModuleContext | ActionResult<never>): v is ActionResult<never> => "ok" in v;

const toProduct = (p: Product): Product => ({
  ...p,
  cost_price: Number(p.cost_price),
  sale_price: p.sale_price === null ? null : Number(p.sale_price),
  reorder_point: p.reorder_point === null ? null : Number(p.reorder_point),
  reorder_quantity: p.reorder_quantity === null ? null : Number(p.reorder_quantity),
});

function productDbError(error: { code: string; message: string; hint: string; details: string }): ActionResult<never> {
  if (error.code === "23505") return fail("Another product already uses this SKU.", { sku: ["SKU is already in use"] });
  return fromDbError(error as Parameters<typeof fromDbError>[0], "product");
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function createProduct(input: ProductInput, opening?: OpeningStockInput): Promise<ActionResult<Product>> {
  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const parsedOpening = openingStockSchema.safeParse(opening);
  if (!parsedOpening.success) return fromZodError(parsedOpening.error);
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("products")
    .insert({ ...parsed.data, workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return productDbError(error);
  const product = toProduct(data as Product);

  const openQty = parsedOpening.data?.quantity;
  if (openQty && openQty > 0) {
    let locationId = parsedOpening.data?.location_id ?? null;
    if (!locationId) {
      const { data: loc } = await ctx.supabase
        .from("inventory_locations")
        .select("id")
        .eq("workspace_id", ctx.workspaceId)
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle();
      locationId = loc?.id ?? null;
    }
    const movement = locationId
      ? await ctx.supabase.from("stock_movements").insert({
          workspace_id: ctx.workspaceId,
          product_id: product.id,
          location_id: locationId,
          type: "receive",
          quantity: openQty,
          unit_cost: product.cost_price,
          reference: "Opening stock",
        })
      : { error: { message: "no location" } };
    if (movement.error) {
      revalidateInventory();
      return fail("The product was created, but its opening stock could not be recorded. Receive it from the product page.");
    }
  }

  revalidateInventory();
  return ok(product);
}

export async function updateProduct(id: string, input: ProductInput): Promise<ActionResult<Product>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = productInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid product.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("products")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return productDbError(error);
  revalidateInventory(id);
  return ok(toProduct(data as Product));
}

export async function setProductActive(id: string, active: boolean): Promise<ActionResult<Product>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid product.");
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("products")
    .update({ is_active: Boolean(active) })
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return fromDbError(error, "product");
  revalidateInventory(id);
  return ok(toProduct(data as Product));
}

/** Deleting is allowed on any plan so data is never held hostage after a downgrade. */
export async function deleteProduct(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid product.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("products")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return fromDbError(error, "product");
  if (!data) return fail("This product was not found or was already deleted.");
  revalidateInventory();
  return ok(null);
}

// ---------------------------------------------------------------------------
// Stock movements
// ---------------------------------------------------------------------------

export async function recordStock(input: StockActionInput): Promise<ActionResult<{ quantity: number }>> {
  const parsed = stockActionSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;
  const v = parsed.data;

  let type: "receive" | "issue" | "transfer" | "adjust" = v.action === "count" ? "adjust" : v.action;
  let quantity = v.quantity;

  if (v.action === "count") {
    const { data: level, error } = await ctx.supabase
      .from("product_stock")
      .select("quantity")
      .eq("workspace_id", ctx.workspaceId)
      .eq("product_id", v.product_id)
      .eq("location_id", v.location_id)
      .maybeSingle();
    if (error) return fromDbError(error, "stock count");
    quantity = roundQty(v.quantity - Number(level?.quantity ?? 0));
    if (quantity === 0) return fail("The count matches the stock on record, so nothing was changed.");
    type = "adjust";
  }

  const { error } = await ctx.supabase.from("stock_movements").insert({
    workspace_id: ctx.workspaceId,
    product_id: v.product_id,
    location_id: v.location_id,
    to_location_id: type === "transfer" ? v.to_location_id : null,
    type,
    quantity,
    unit_cost: type === "receive" ? v.unit_cost : null,
    reference: v.reference,
    note: v.note ?? (v.action === "count" ? "Stock count" : null),
  });
  if (error) return fromDbError(error, "stock movement");
  revalidateInventory(v.product_id);
  return ok({ quantity });
}

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

async function clearDefault(ctx: ModuleContext, exceptId?: string) {
  let q = ctx.supabase.from("inventory_locations").update({ is_default: false }).eq("workspace_id", ctx.workspaceId).eq("is_default", true);
  if (exceptId) q = q.neq("id", exceptId);
  return q;
}

function locationDbError(error: Parameters<typeof fromDbError>[0]): ActionResult<never> {
  if (error.code === "23505") return fail("A location with this name already exists.", { name: ["Name is already in use"] });
  return fromDbError(error, "location");
}

export async function createLocation(input: LocationInput): Promise<ActionResult<InventoryLocation>> {
  const parsed = locationInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  if (parsed.data.is_default) {
    const { error } = await clearDefault(ctx);
    if (error) return locationDbError(error);
  }
  const { data, error } = await ctx.supabase
    .from("inventory_locations")
    .insert({ ...parsed.data, workspace_id: ctx.workspaceId })
    .select("id, workspace_id, name, address, is_default")
    .single();
  if (error) return locationDbError(error);
  revalidateInventory();
  return ok(data as InventoryLocation);
}

export async function updateLocation(id: string, input: LocationInput): Promise<ActionResult<InventoryLocation>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = locationInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid location.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  if (parsed.data.is_default) {
    const { error } = await clearDefault(ctx, parsedId.data);
    if (error) return locationDbError(error);
  }
  const { data, error } = await ctx.supabase
    .from("inventory_locations")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, workspace_id, name, address, is_default")
    .single();
  if (error) return locationDbError(error);
  revalidateInventory();
  return ok(data as InventoryLocation);
}

export async function deleteLocation(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid location.");
  const ctx = await getModuleContext();
  if (!canWrite(ctx.role)) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("inventory_locations")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error?.code === "23503") {
    return fail("This location has stock history, so it can't be deleted. Transfer its stock elsewhere and keep it for the record.");
  }
  if (error) return fromDbError(error, "location");
  if (!data) return fail("This location was not found or was already deleted.");
  revalidateInventory();
  return ok(null);
}

// ---------------------------------------------------------------------------
// Reorder task (links Inventory to Tasks and the supplier in the CRM)
// ---------------------------------------------------------------------------

export async function createReorderTask(productId: string): Promise<ActionResult<{ id: string }>> {
  const parsedId = idSchema.safeParse(productId);
  if (!parsedId.success) return fail("Invalid product.");
  const ctx = await inventoryWriter();
  if (isFailure(ctx)) return ctx;

  const [{ data: product, error }, { data: levels }] = await Promise.all([
    ctx.supabase
      .from("products")
      .select("id, name, sku, unit, reorder_point, reorder_quantity, supplier_id")
      .eq("workspace_id", ctx.workspaceId)
      .eq("id", parsedId.data)
      .maybeSingle(),
    ctx.supabase.from("product_stock").select("quantity").eq("workspace_id", ctx.workspaceId).eq("product_id", parsedId.data),
  ]);
  if (error) return fromDbError(error, "product");
  if (!product) return fail("This product was not found.");

  const onHand = roundQty((levels ?? []).reduce((s, l) => s + Number(l.quantity), 0));
  const qty = suggestedReorderQty({
    onHand,
    reorder_point: product.reorder_point === null ? null : Number(product.reorder_point),
    reorder_quantity: product.reorder_quantity === null ? null : Number(product.reorder_quantity),
  });
  const description = [
    `On hand: ${formatQty(onHand, product.unit)}.`,
    product.reorder_point !== null ? `Reorder point: ${formatQty(Number(product.reorder_point), product.unit)}.` : null,
    qty ? `Suggested order: ${formatQty(qty, product.unit)}.` : null,
    `When it arrives, receive it on the product page in Inventory.`,
  ]
    .filter(Boolean)
    .join("\n");

  const { data: first } = await ctx.supabase
    .from("tasks")
    .select("position")
    .eq("workspace_id", ctx.workspaceId)
    .eq("status", "todo")
    .order("position", { ascending: true })
    .limit(1)
    .maybeSingle();

  const { data: task, error: taskError } = await ctx.supabase
    .from("tasks")
    .insert({
      workspace_id: ctx.workspaceId,
      title: `Reorder ${product.name}${product.sku ? ` (${product.sku})` : ""}`.slice(0, 300),
      description,
      priority: "high",
      status: "todo",
      company_id: product.supplier_id,
      assignee_id: ctx.userId,
      due_date: format(addDays(new Date(), 2), "yyyy-MM-dd"),
      position: (first?.position ?? 1024) - 1024,
    })
    .select("id")
    .single();
  if (taskError) return fromDbError(taskError, "task");
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  if (product.supplier_id) revalidatePath(`/crm/companies/${product.supplier_id}`);
  return ok({ id: task.id });
}
