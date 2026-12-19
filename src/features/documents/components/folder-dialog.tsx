"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { Field } from "../../shared/components/field";
import { useAction } from "../../shared/components/use-action";
import { createFolder, renameFolder } from "../actions";
import type { DocumentFolder } from "../types";

export function FolderDialog({
  open,
  onOpenChange,
  folder,
  parentId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Rename this folder; omit to create one in `parentId`. */
  folder?: DocumentFolder | null;
  parentId?: string | null;
}) {
  const [name, setName] = useState("");
  const save = useAction((value: string) => (folder ? renameFolder(folder.id, { name: value }) : createFolder({ name: value, parent_id: parentId ?? null })), {
    success: folder ? "Folder renamed" : "Folder created",
  });
  const { setFieldErrors } = save;

  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (folder?.id ?? "new") : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      setName(folder?.name ?? "");
      setFieldErrors({});
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (await save.run(name)) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !save.pending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5" noValidate>
          <DialogHeader>
            <DialogTitle>{folder ? "Rename folder" : "New folder"}</DialogTitle>
            <DialogDescription>{folder ? "Give this folder a new name." : "Group related files, like contracts or receipts."}</DialogDescription>
          </DialogHeader>
          <Field label="Name" htmlFor="folder-name" error={save.fieldErrors.name}>
            <Input
              id="folder-name"
              autoFocus
              value={name}
              maxLength={120}
              placeholder="e.g. Contracts"
              aria-invalid={Boolean(save.fieldErrors.name) || undefined}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.pending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.pending || !name.trim()}>
              {save.pending ? "Saving…" : folder ? "Rename" : "Create folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
