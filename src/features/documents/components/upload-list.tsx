"use client";

import { CheckCircle2, CircleAlert, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatBytes } from "../files";
import { FileIcon } from "./file-icon";
import type { UploadItem } from "./use-upload";

export function UploadList({ items, onClear }: { items: UploadItem[]; onClear: () => void }) {
  if (!items.length) return null;
  const busy = items.filter((i) => i.state === "uploading").length;
  return (
    <div className="rounded-xl border bg-card" aria-live="polite">
      <div className="flex items-center gap-2 border-b px-4 py-2">
        <p className="text-xs font-medium">{busy ? `Uploading ${busy} of ${items.length}…` : "Uploads finished"}</p>
        {!busy ? (
          <Button variant="ghost" size="icon-sm" className="ml-auto text-muted-foreground" onClick={onClear} aria-label="Dismiss uploads">
            <X />
          </Button>
        ) : null}
      </div>
      <ul className="max-h-48 divide-y overflow-y-auto">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-3 px-4 py-2 text-sm">
            <FileIcon name={i.name} className="size-6 rounded-md [&_svg]:size-3.5" />
            <span className="min-w-0 flex-1 truncate">{i.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{formatBytes(i.size)}</span>
            {i.state === "uploading" ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Uploading" />
            ) : i.state === "done" ? (
              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-label="Uploaded" />
            ) : (
              <span className="flex items-center gap-1 text-xs text-destructive">
                <CircleAlert className="size-4" /> {i.error ?? "Failed"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
