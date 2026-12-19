import type { MovementType, StockStatus } from "./options";

/** Row shapes for the inventory tables in 20261219121000_inventory_employees.sql. */

export interface Product {
  id: string;
  workspace_id: string;
  supplier_id: string | null;
  sku: string | null;
  name: string;
  description: string | null;
  category: string | null;
  unit: string;
  cost_price: number;
  sale_price: number | null;
  reorder_point: number | null;
  reorder_quantity: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryLocation {
  id: string;
  workspace_id: string;
  name: string;
  address: string | null;
  is_default: boolean;
}

export interface StockLevel {
  product_id: string;
  location_id: string;
  quantity: number;
}

export interface StockMovement {
  id: string;
  workspace_id: string;
  product_id: string;
  location_id: string;
  to_location_id: string | null;
  type: MovementType;
  quantity: number;
  unit_cost: number | null;
  reference: string | null;
  note: string | null;
  occurred_at: string;
  created_by: string | null;
}

/** A product with its stock summed across locations. */
export interface ProductWithStock extends Product {
  onHand: number;
  /** On hand valued at cost price. */
  value: number;
  byLocation: Record<string, number>;
  status: StockStatus;
}
