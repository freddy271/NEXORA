"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import type { Lookups } from "../../shared/types";
import { createReorderTask, deleteProduct, setProductActive } from "../actions";
import type { InventoryLocation, ProductWithStock } from "../types";
import { ProductFormDialog } from "./product-form-dialog";
import type { ProductRowActions } from "./products-table";
import { StockDialog, type StockDialogTarget } from "./stock-dialog";

/**
 * Product actions shared by the inventory list and the product page: stock
 * dialog, edit dialog, reorder task, archive and delete.
 */
export function useProductActions({
  products,
  locations,
  companies,
  categories,
  afterDelete,
}: {
  products: ProductWithStock[];
  locations: InventoryLocation[];
  companies: Lookups["companies"];
  categories: string[];
  afterDelete?: () => void;
}) {
  const router = useRouter();
  const [stockTarget, setStockTarget] = useState<StockDialogTarget | null>(null);
  const [editing, setEditing] = useState<{ open: boolean; item: ProductWithStock | null }>({ open: false, item: null });
  const [deleting, setDeleting] = useState<ProductWithStock | null>(null);

  const actions: ProductRowActions = {
    onStock: (p, action) => setStockTarget({ action, productId: p.id }),
    onEdit: (p) => setEditing({ open: true, item: p }),
    onReorder: async (p) => {
      const result = await createReorderTask(p.id);
      if (!result.ok) return void toast.error(result.error);
      toast.success(`Reorder task created for ${p.name}`, {
        action: { label: "View tasks", onClick: () => router.push("/tasks") },
      });
    },
    onArchive: async (p) => {
      const result = await setProductActive(p.id, !p.is_active);
      if (!result.ok) return void toast.error(result.error);
      toast.success(p.is_active ? `${p.name} archived` : `${p.name} restored`);
    },
    onDelete: (p) => setDeleting(p),
  };

  const dialogs = (
    <>
      <StockDialog
        target={stockTarget}
        onOpenChange={(o) => !o && setStockTarget(null)}
        products={products}
        locations={locations}
      />
      <ProductFormDialog
        open={editing.open}
        onOpenChange={(open) => setEditing((s) => ({ ...s, open }))}
        product={editing.item}
        locations={locations}
        companies={companies}
        categories={categories}
      />
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete product?"
        description={
          <>
            <span className="font-medium text-foreground">{deleting?.name}</span> and its whole stock history will be
            permanently deleted. To keep the history, archive it instead.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          const result = await deleteProduct(deleting.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Product deleted");
          afterDelete?.();
        }}
      />
    </>
  );

  return { actions, dialogs, openStock: setStockTarget, openNew: () => setEditing({ open: true, item: null }) };
}
