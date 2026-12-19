"use client";

import { Download, Eye, MoreHorizontal, Pencil, Trash2, Unlink } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { DocumentFile } from "../types";
import { downloadDocument } from "./document-preview-dialog";

export function DocumentRowMenu({
  doc,
  canEdit,
  onPreview,
  onEdit,
  onDetach,
  onDelete,
}: {
  doc: DocumentFile;
  canEdit: boolean;
  onPreview: (doc: DocumentFile) => void;
  onEdit?: (doc: DocumentFile) => void;
  onDetach?: (doc: DocumentFile) => void;
  onDelete?: (doc: DocumentFile) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${doc.name}`} className="text-muted-foreground">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onPreview(doc)}>
          <Eye /> Preview
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void downloadDocument(doc)}>
          <Download /> Download
        </DropdownMenuItem>
        {canEdit && onEdit ? (
          <DropdownMenuItem onSelect={() => onEdit(doc)}>
            <Pencil /> Edit details
          </DropdownMenuItem>
        ) : null}
        {canEdit && onDetach ? (
          <DropdownMenuItem onSelect={() => onDetach(doc)}>
            <Unlink /> Remove from here
          </DropdownMenuItem>
        ) : null}
        {canEdit && onDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(doc)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
