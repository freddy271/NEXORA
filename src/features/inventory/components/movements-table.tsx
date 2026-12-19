import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { MemberAvatar } from "../../shared/components/member-avatar";
import { OptionBadge } from "../../shared/components/option-badge";
import { RelativeTime } from "../../shared/components/relative-time";
import type { Member } from "../../shared/types";
import { MOVEMENT_TYPE } from "../options";
import { formatQty } from "../stock";
import type { InventoryLocation, Product, StockMovement } from "../types";

/** Signed change in stock caused by a movement (transfers net to zero). */
function signedQty(m: StockMovement): number {
  if (m.type === "receive" || m.type === "adjust") return m.quantity;
  if (m.type === "issue") return -m.quantity;
  return m.quantity;
}

export function MovementsTable({
  movements,
  products,
  locations,
  members,
  showProduct = true,
}: {
  movements: StockMovement[];
  products: Map<string, Pick<Product, "id" | "name" | "unit">>;
  locations: Map<string, InventoryLocation>;
  members: Map<string, Member>;
  showProduct?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">When</TableHead>
            {showProduct ? <TableHead>Product</TableHead> : null}
            <TableHead>Type</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="hidden md:table-cell">Location</TableHead>
            <TableHead className="hidden lg:table-cell">Reference</TableHead>
            <TableHead className="hidden sm:table-cell">By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {movements.map((m) => {
            const product = products.get(m.product_id);
            const qty = signedQty(m);
            return (
              <TableRow key={m.id}>
                <TableCell className="pl-4 text-sm whitespace-nowrap text-muted-foreground">
                  <RelativeTime value={m.occurred_at} />
                </TableCell>
                {showProduct ? (
                  <TableCell className="max-w-56">
                    {product ? (
                      <Link href={`/inventory/products/${product.id}`} className="block truncate font-medium hover:underline">
                        {product.name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Deleted product</span>
                    )}
                  </TableCell>
                ) : null}
                <TableCell>
                  <OptionBadge option={MOVEMENT_TYPE.get(m.type)} />
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-medium whitespace-nowrap tabular-nums",
                    m.type !== "transfer" && qty > 0 && "text-emerald-700 dark:text-emerald-400",
                    m.type !== "transfer" && qty < 0 && "text-red-600 dark:text-red-400",
                  )}
                >
                  {m.type === "transfer" ? "" : qty > 0 ? "+" : "−"}
                  {formatQty(Math.abs(qty))}
                  {product ? <span className="ml-1 text-xs font-normal text-muted-foreground">{product.unit}</span> : null}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                  <span className="inline-flex items-center gap-1">
                    {locations.get(m.location_id)?.name ?? "—"}
                    {m.to_location_id ? (
                      <>
                        <ArrowRight className="size-3" />
                        {locations.get(m.to_location_id)?.name ?? "—"}
                      </>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="hidden max-w-60 lg:table-cell">
                  <span className="block truncate text-sm text-muted-foreground" title={m.note ?? undefined}>
                    {m.reference ?? m.note ?? "—"}
                  </span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {m.created_by ? <MemberAvatar member={members.get(m.created_by)} /> : <span className="text-muted-foreground">—</span>}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
