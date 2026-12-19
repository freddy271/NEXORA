"use client";

import { ArrowDownToLine, ArrowUpFromLine, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

import type { Lookups } from "../../shared/types";
import type { InventoryLocation, ProductWithStock } from "../types";
import { ProductMenu } from "./products-table";
import { useProductActions } from "./use-product-actions";

export function ProductDetailActions({
  product,
  locations,
  companies,
  categories,
}: {
  product: ProductWithStock;
  locations: InventoryLocation[];
  companies: Lookups["companies"];
  categories: string[];
}) {
  const router = useRouter();
  const { actions, dialogs } = useProductActions({
    products: [product],
    locations,
    companies,
    categories,
    afterDelete: () => router.push("/inventory"),
  });

  return (
    <>
      {product.is_active ? (
        <>
          <Button variant="outline" onClick={() => actions.onStock(product, "issue")} disabled={product.onHand <= 0}>
            <ArrowUpFromLine /> Issue
          </Button>
          <Button onClick={() => actions.onStock(product, "receive")}>
            <ArrowDownToLine /> Receive
          </Button>
        </>
      ) : null}
      <ProductMenu
        product={product}
        canTransfer={locations.length > 1}
        actions={actions}
        trigger={
          <Button variant="outline">
            More <ChevronDown />
          </Button>
        }
      />
      {dialogs}
    </>
  );
}
