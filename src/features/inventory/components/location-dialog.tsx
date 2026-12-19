"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { Field } from "../../shared/components/field";
import { useAction } from "../../shared/components/use-action";
import { createLocation, updateLocation } from "../actions";
import type { LocationInput } from "../schema";
import type { InventoryLocation } from "../types";

export function LocationDialog({
  open,
  onOpenChange,
  location,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  location: InventoryLocation | null;
}) {
  const toForm = (l: InventoryLocation | null) => ({ name: l?.name ?? "", address: l?.address ?? "", is_default: l?.is_default ?? false });
  const [form, setForm] = useState(() => toForm(location));
  const save = useAction(
    (input: LocationInput) => (location ? updateLocation(location.id, input) : createLocation(input)),
    { success: location ? "Location updated" : "Location added" },
  );
  const { setFieldErrors } = save;
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (location?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setForm(toForm(location));
      setFieldErrors({});
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run(form)) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{location ? "Edit location" : "New location"}</DialogTitle>
            <DialogDescription>A warehouse, shop, storage room or vehicle where you keep stock.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="Name" htmlFor="location-name" error={save.fieldErrors.name}>
              <Input
                id="location-name"
                autoFocus
                value={form.name}
                maxLength={100}
                aria-invalid={Boolean(save.fieldErrors.name) || undefined}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="Address" htmlFor="location-address" error={save.fieldErrors.address}>
              <Input
                id="location-address"
                value={form.address}
                maxLength={1000}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </Field>
            <div className="flex items-center gap-2">
              <Checkbox
                id="location-default"
                checked={form.is_default}
                disabled={location?.is_default}
                onCheckedChange={(v) => setForm((f) => ({ ...f, is_default: v === true }))}
              />
              <Label htmlFor="location-default" className="text-sm font-normal">
                Default location for new stock
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending}>
              {save.pending ? "Saving…" : location ? "Save changes" : "Add location"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
