"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { Field } from "../../shared/components/field";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import { recordStock } from "../actions";
import { STOCK_ACTION_LABEL, STOCK_ACTIONS, type StockAction } from "../options";
import { formatQty, roundQty } from "../stock";
import type { InventoryLocation, ProductWithStock } from "../types";

type FormState = {
  action: StockAction;
  product_id: string | null;
  location_id: string | null;
  to_location_id: string | null;
  quantity: string;
  unit_cost: string;
  reference: string;
  note: string;
};

const DONE_MESSAGE: Record<StockAction, string> = {
  receive: "Stock received",
  issue: "Stock issued",
  transfer: "Stock transferred",
  count: "Stock count saved",
};

export interface StockDialogTarget {
  action: StockAction;
  productId?: string;
  locationId?: string;
}

export function StockDialog({
  target,
  onOpenChange,
  products,
  locations,
}: {
  /** Open with this action and optional product; null closes. */
  target: StockDialogTarget | null;
  onOpenChange: (open: boolean) => void;
  products: ProductWithStock[];
  locations: InventoryLocation[];
}) {
  const open = Boolean(target);
  const defaultLocation = locations.find((l) => l.is_default)?.id ?? locations[0]?.id ?? null;
  const init = (t: StockDialogTarget | null): FormState => {
    const product = products.find((p) => p.id === t?.productId);
    return {
      action: t?.action ?? "receive",
      product_id: t?.productId ?? null,
      location_id: t?.locationId ?? defaultLocation,
      to_location_id: null,
      quantity: "",
      unit_cost: product ? String(product.cost_price) : "",
      reference: "",
      note: "",
    };
  };
  const [form, setForm] = useState<FormState>(() => init(target));
  const save = useAction(recordStock, {
    success: () => DONE_MESSAGE[form.action],
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<StockDialogTarget | null>(null);
  if (target !== openedFor) {
    setOpenedFor(target);
    if (target) {
      setForm(init(target));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;
  const product = products.find((p) => p.id === form.product_id);
  const atLocation = product && form.location_id ? (product.byLocation[form.location_id] ?? 0) : null;
  const qty = Number(form.quantity);
  const validQty = form.quantity !== "" && Number.isFinite(qty);
  const after =
    atLocation === null || !validQty
      ? null
      : form.action === "receive"
        ? atLocation + qty
        : form.action === "count"
          ? qty
          : atLocation - qty;
  const labels = STOCK_ACTION_LABEL[form.action];
  const locationOptions = locations.map((l) => ({ value: l.id, label: l.name }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const done = await save.run({
      ...form,
      product_id: form.product_id ?? "",
      location_id: form.location_id ?? "",
    });
    if (done) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{labels.title}</DialogTitle>
            <DialogDescription>{labels.description}</DialogDescription>
          </DialogHeader>

          <div className="flex rounded-lg border p-0.5" role="radiogroup" aria-label="Stock action">
            {STOCK_ACTIONS.map((a) => (
              <button
                key={a}
                type="button"
                role="radio"
                aria-checked={form.action === a}
                onClick={() => set("action", a)}
                disabled={a === "transfer" && locations.length < 2}
                className={cn(
                  "h-7 flex-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40",
                  form.action === a && "bg-muted text-foreground",
                )}
              >
                {a === "count" ? "Count" : STOCK_ACTION_LABEL[a].verb}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product" htmlFor="stock-product" error={errors.product_id} className="sm:col-span-2">
              <OptionSelect
                id="stock-product"
                value={form.product_id}
                placeholder="Choose a product"
                invalid={Boolean(errors.product_id)}
                options={products
                  .filter((p) => p.is_active || p.id === form.product_id)
                  .map((p) => ({ value: p.id, label: p.sku ? `${p.name} · ${p.sku}` : p.name }))}
                onChange={(v) => {
                  const next = products.find((p) => p.id === v);
                  setForm((f) => ({ ...f, product_id: v, unit_cost: next ? String(next.cost_price) : f.unit_cost }));
                }}
              />
            </Field>
            <Field
              label={form.action === "transfer" ? "From" : "Location"}
              htmlFor="stock-location"
              error={errors.location_id}
              className={form.action === "transfer" ? undefined : "sm:col-span-2"}
            >
              <OptionSelect
                id="stock-location"
                value={form.location_id}
                placeholder="Choose a location"
                invalid={Boolean(errors.location_id)}
                options={locationOptions}
                onChange={(v) => set("location_id", v)}
              />
            </Field>
            {form.action === "transfer" ? (
              <Field label="To" htmlFor="stock-to-location" error={errors.to_location_id}>
                <OptionSelect
                  id="stock-to-location"
                  value={form.to_location_id}
                  placeholder="Choose a location"
                  invalid={Boolean(errors.to_location_id)}
                  options={locationOptions.filter((l) => l.value !== form.location_id)}
                  onChange={(v) => set("to_location_id", v)}
                />
              </Field>
            ) : null}
            <Field
              label={form.action === "count" ? "Counted quantity" : "Quantity"}
              htmlFor="stock-qty"
              error={errors.quantity}
              className={form.action === "receive" ? undefined : "sm:col-span-2"}
            >
              <Input
                id="stock-qty"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                autoFocus={Boolean(target?.productId)}
                value={form.quantity}
                aria-invalid={Boolean(errors.quantity) || undefined}
                onChange={(e) => set("quantity", e.target.value)}
              />
            </Field>
            {form.action === "receive" ? (
              <Field label="Unit cost" htmlFor="stock-cost" error={errors.unit_cost}>
                <Input
                  id="stock-cost"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={form.unit_cost}
                  onChange={(e) => set("unit_cost", e.target.value)}
                />
              </Field>
            ) : null}
            {product && atLocation !== null ? (
              <div className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm sm:col-span-2">
                <span className="text-muted-foreground">At this location</span>
                <span className="font-medium tabular-nums">{formatQty(atLocation, product.unit)}</span>
                {after !== null ? (
                  <>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                    <span
                      className={cn(
                        "font-medium tabular-nums",
                        after < 0 && "text-destructive",
                      )}
                    >
                      {formatQty(roundQty(after), product.unit)}
                    </span>
                    {after < 0 ? <span className="text-xs text-destructive">Not enough stock</span> : null}
                  </>
                ) : null}
              </div>
            ) : null}
            <Field label="Reference" htmlFor="stock-ref" error={errors.reference} hint="Order, invoice or delivery number" className="sm:col-span-2">
              <Input id="stock-ref" value={form.reference} maxLength={200} onChange={(e) => set("reference", e.target.value)} />
            </Field>
            <Field label="Note" htmlFor="stock-note" error={errors.note} className="sm:col-span-2">
              <Textarea id="stock-note" rows={2} value={form.note} maxLength={2000} onChange={(e) => set("note", e.target.value)} />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending || (after !== null && after < 0)}>
              {save.pending ? "Saving…" : labels.verb}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
