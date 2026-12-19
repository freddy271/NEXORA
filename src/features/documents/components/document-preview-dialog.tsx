"use client";

import { Download, FileQuestion, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import { formatDate } from "../../shared/format";
import { getDocumentUrl } from "../actions";
import { TEXT_PREVIEW_BYTES, formatBytes, previewKind } from "../files";
import type { DocumentFile } from "../types";

type Preview = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; url: string; text?: string; truncated?: boolean };

/** Opens a short-lived signed link to the file in a new tab as a download. */
export async function downloadDocument(doc: Pick<DocumentFile, "id">) {
  const result = await getDocumentUrl(doc.id, "download");
  if (!result.ok) {
    toast.error(result.error);
    return;
  }
  const a = document.createElement("a");
  a.href = result.data.url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function DocumentPreviewDialog({ doc, onOpenChange }: { doc: DocumentFile | null; onOpenChange: (open: boolean) => void }) {
  const [preview, setPreview] = useState<Preview>({ status: "loading" });
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const kind = doc ? previewKind(doc.name, doc.mime_type) : null;

  if ((doc?.id ?? null) !== loadedFor) {
    setLoadedFor(doc?.id ?? null);
    setPreview({ status: "loading" });
  }

  useEffect(() => {
    if (!doc || !kind) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await getDocumentUrl(doc.id, "view");
        if (cancelled) return;
        if (!result.ok) return setPreview({ status: "error", message: result.error });
        if (kind !== "text") return setPreview({ status: "ready", url: result.data.url });
        const res = await fetch(result.data.url, { headers: { Range: `bytes=0-${TEXT_PREVIEW_BYTES - 1}` } });
        if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!cancelled)
          setPreview({ status: "ready", url: result.data.url, text: text.slice(0, TEXT_PREVIEW_BYTES), truncated: doc.size_bytes > TEXT_PREVIEW_BYTES });
      } catch (error) {
        console.error(error);
        if (!cancelled) setPreview({ status: "error", message: "Could not load the preview." });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, kind]);

  return (
    <Dialog open={Boolean(doc)} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-4 sm:max-w-4xl">
        <DialogHeader className="pr-8">
          <DialogTitle className="truncate">{doc?.name}</DialogTitle>
          <DialogDescription>
            {doc ? `${formatBytes(doc.size_bytes)} · Uploaded ${formatDate(doc.created_at)}` : null}
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-[320px] flex-1 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
          {!kind ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <FileQuestion className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">No preview for this file type</p>
              <p className="text-sm text-muted-foreground">Download the file to open it.</p>
            </div>
          ) : preview.status === "loading" ? (
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading preview" />
          ) : preview.status === "error" ? (
            <p className="p-10 text-sm text-muted-foreground">{preview.message}</p>
          ) : kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimizable
            <img src={preview.url} alt={doc?.name ?? ""} className="max-h-[70vh] max-w-full object-contain" />
          ) : kind === "pdf" ? (
            <iframe src={preview.url} title={doc?.name} className="h-[70vh] w-full bg-white" />
          ) : kind === "audio" ? (
            <audio src={preview.url} controls className="w-full max-w-md" />
          ) : kind === "video" ? (
            <video src={preview.url} controls className="max-h-[70vh] max-w-full" />
          ) : (
            <div className="h-[70vh] w-full overflow-auto">
              <pre className="p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{preview.text}</pre>
              {preview.truncated ? (
                <p className="border-t px-4 py-2 text-xs text-muted-foreground">
                  Showing the first {formatBytes(TEXT_PREVIEW_BYTES)}. Download the file to see all of it.
                </p>
              ) : null}
            </div>
          )}
        </div>
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => doc && downloadDocument(doc)} disabled={!doc}>
            <Download /> Download
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
