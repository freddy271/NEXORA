"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { Field } from "../../shared/components/field";
import { OptionSelect } from "../../shared/components/option-select";
import { useAction } from "../../shared/components/use-action";
import type { Lookups } from "../../shared/types";
import { createProduct, updateProduct } from "../actions";
import type { ProductInput } from "../schema";
import type { InventoryLocation, Product } from "../types";

type FormState = {
  name: string;
  sku: string;
  category: string;
  unit: string;
  cost_price: string;
  sale_price: string;
  reorder_point: string;
  reorder_quantity: string;
  supplier_id: string | null;
  description: string;
  opening_qty: string;
  opening_location: string | null;
};

const str = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));

function toForm(p: Product | null | undefined, defaultLocation: string | null): FormState {
  return {
    name: p?.name ?? "",
    sku: p?.sku ?? "",
    category: p?.category ?? "",
    unit: p?.unit ?? "pcs",
    cost_price: p ? str(p.cost_price) : "",
    sale_price: str(p?.sale_price),
    reorder_point: str(p?.reorder_point),
    reorder_quantity: str(p?.reorder_quantity),
    supplier_id: p?.supplier_id ?? null,
    description: p?.description ?? "",
    opening_qty: "",
    opening_location: defaultLocation,
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  locations,
  companies,
  categories,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product?: Product | null;
  locations: InventoryLocation[];
  companies: Lookups["companies"];
  categories: string[];
  onSaved?: (p: Product) => void;
}) {
  const defaultLocation = locations.find((l) => l.is_default)?.id ?? locations[0]?.id ?? null;
  const [form, setForm] = useState<FormState>(() => toForm(product, defaultLocation));
  const isEdit = Boolean(product);
  const save = useAction(
    ({ input, opening }: { input: ProductInput; opening?: { quantity: string; location_id: string | null } }) =>
      product ? updateProduct(product.id, input) : createProduct(input, opening),
    { success: isEdit ? "Product updated" : "Product created" },
  );
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (product?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(product, defaultLocation));
      setFieldErrors({});
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const errors = save.fieldErrors;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const { opening_qty, opening_location, ...input } = form;
    const saved = await save.run({
      input,
      opening: isEdit ? undefined : { quantity: opening_qty, location_id: opening_location },
    });
    if (saved) {
      onSaved?.(saved);
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Edit product" : "New product"}</DialogTitle>
            <DialogDescription>
              {isEdit
                ? "Update the product details. Change stock with Receive, Issue, Transfer or Count."
                : "Add something you buy, make or sell. Stock is tracked per location."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-6">
            <Field label="Product name" htmlFor="product-name" error={errors.name} className="sm:col-span-4">
              <Input
                id="product-name"
                autoFocus
                value={form.name}
                maxLength={200}
                aria-invalid={Boolean(errors.name) || undefined}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label="SKU" htmlFor="product-sku" error={errors.sku} className="sm:col-span-2">
              <Input
                id="product-sku"
                value={form.sku}
                maxLength={64}
                aria-invalid={Boolean(errors.sku) || undefined}
                onChange={(e) => set("sku", e.target.value)}
              />
            </Field>
            <Field label="Category" htmlFor="product-category" error={errors.category} className="sm:col-span-3">
              <Input
                id="product-category"
                list="product-categories"
                value={form.category}
                maxLength={100}
                onChange={(e) => set("category", e.target.value)}
              />
              <datalist id="product-categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="Unit" htmlFor="product-unit" error={errors.unit} hint="pcs, kg, box…" className="sm:col-span-1">
              <Input id="product-unit" value={form.unit} maxLength={20} onChange={(e) => set("unit", e.target.value)} />
            </Field>
            <Field label="Supplier" htmlFor="product-supplier" className="sm:col-span-2">
              <OptionSelect
                id="product-supplier"
                nullable
                noneLabel="No supplier"
                placeholder="No supplier"
                value={form.supplier_id}
                options={companies.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(v) => set("supplier_id", v)}
              />
            </Field>
            <Field label="Cost price" htmlFor="product-cost" error={errors.cost_price} hint="Used for inventory value" className="sm:col-span-3">
              <Input
                id="product-cost"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={form.cost_price}
                placeholder="0.00"
                aria-invalid={Boolean(errors.cost_price) || undefined}
                onChange={(e) => set("cost_price", e.target.value)}
              />
            </Field>
            <Field label="Sale price" htmlFor="product-price" error={errors.sale_price} className="sm:col-span-3">
              <Input
                id="product-price"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={form.sale_price}
                placeholder="Optional"
                aria-invalid={Boolean(errors.sale_price) || undefined}
                onChange={(e) => set("sale_price", e.target.value)}
              />
            </Field>
            <Field
              label="Reorder point"
              htmlFor="product-reorder-point"
              error={errors.reorder_point}
              hint="Alert when stock falls to this level"
              className="sm:col-span-3"
            >
              <Input
                id="product-reorder-point"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={form.reorder_point}
                placeholder="No alert"
                aria-invalid={Boolean(errors.reorder_point) || undefined}
                onChange={(e) => set("reorder_point", e.target.value)}
              />
            </Field>
            <Field
              label="Reorder quantity"
              htmlFor="product-reorder-qty"
              error={errors.reorder_quantity}
              hint="How much you usually order"
              className="sm:col-span-3"
            >
              <Input
                id="product-reorder-qty"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={form.reorder_quantity}
                placeholder="Optional"
                aria-invalid={Boolean(errors.reorder_quantity) || undefined}
                onChange={(e) => set("reorder_quantity", e.target.value)}
              />
            </Field>
            {!isEdit ? (
              <>
                <Field label="Opening stock" htmlFor="product-opening" error={errors.quantity} className="sm:col-span-3">
                  <Input
                    id="product-opening"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={form.opening_qty}
                    placeholder="0"
                    onChange={(e) => set("opening_qty", e.target.value)}
                  />
                </Field>
                <Field label="At location" htmlFor="product-opening-location" className="sm:col-span-3">
                  <OptionSelect
                    id="product-opening-location"
                    value={form.opening_location}
                    options={locations.map((l) => ({ value: l.id, label: l.name }))}
                    onChange={(v) => set("opening_location", v)}
                    disabled={!locations.length}
                    placeholder={locations.length ? "Choose a location" : "No locations"}
                  />
                </Field>
              </>
            ) : null}
            <Field label="Description" htmlFor="product-description" error={errors.description} className="sm:col-span-6">
              <Textarea
                id="product-description"
                rows={2}
                value={form.description}
                maxLength={5000}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
