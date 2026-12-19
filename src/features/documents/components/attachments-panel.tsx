"use client";

import { Link2, Loader2, Paperclip, Search, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { Section } from "../../shared/components/detail";
import { EmptyState } from "../../shared/components/empty-state";
import { RelativeTime } from "../../shared/components/relative-time";
import { listAttachments, searchAttachableDocuments, setDocumentLink } from "../actions";
import { formatBytes } from "../files";
import type { AttachmentTarget, DocumentFile } from "../types";
import { DocumentPreviewDialog } from "./document-preview-dialog";
import { DocumentRowMenu } from "./document-row-menu";
import { FileIcon } from "./file-icon";
import { UploadList } from "./upload-list";
import { useDocumentUpload } from "./use-upload";

/**
 * Files attached to one record (project, task, company or deal). Pass
 * `initial` when the page already loaded them; without it the panel loads
 * them itself, which suits dialogs.
 */
export function AttachmentsPanel({
  target,
  initial,
  canEdit,
  title = "Files",
  className,
}: {
  target: AttachmentTarget;
  initial?: DocumentFile[];
  canEdit: boolean;
  title?: string;
  className?: string;
}) {
  const [docs, setDocs] = useState<DocumentFile[] | null>(initial ?? null);
  const [synced, setSynced] = useState(initial);
  if (initial !== synced) {
    setSynced(initial);
    if (initial) setDocs(initial);
  }
  const [previewing, setPreviewing] = useState<DocumentFile | null>(null);
  const [picking, setPicking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { field, id } = target;

  const reload = useCallback(async () => {
    const result = await listAttachments({ field, id });
    if (result.ok) setDocs(result.data);
    else toast.error(result.error);
  }, [field, id]);

  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    listAttachments({ field, id }).then((result) => {
      if (cancelled) return;
      if (result.ok) setDocs(result.data);
      else setDocs([]);
    });
    return () => {
      cancelled = true;
    };
  }, [field, id, initial]);

  const links = useMemo(() => ({ [field]: id }), [field, id]);
  const { upload, items, clear, uploading } = useDocumentUpload({ links, onUploaded: () => void reload() });

  async function detach(doc: DocumentFile) {
    const result = await setDocumentLink(doc.id, { field, id }, false);
    if (!result.ok) return toast.error(result.error);
    toast.success("File removed from here. It's still in Documents.");
    setDocs((prev) => prev?.filter((d) => d.id !== doc.id) ?? null);
  }

  return (
    <Section
      title={title}
      count={docs?.length}
      className={className}
      actions={
        canEdit ? (
          <>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPicking(true)}>
              <Link2 /> Attach
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => fileInput.current?.click()} disabled={uploading}>
              <Upload /> Upload
            </Button>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        ) : null
      }
    >
      <UploadList items={items} onClear={clear} />
      {docs === null ? (
        <div className="flex h-16 items-center justify-center rounded-xl border">
          <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading files" />
        </div>
      ) : docs.length === 0 ? (
        <EmptyState compact icon={Paperclip} title="No files" description="Attach contracts, briefs or receipts so they're with the work." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2">
              <button
                type="button"
                onClick={() => setPreviewing(d)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileIcon name={d.name} mimeType={d.mime_type} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium" title={d.name}>
                    {d.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatBytes(d.size_bytes)} · <RelativeTime value={d.created_at} />
                  </span>
                </span>
              </button>
              <DocumentRowMenu doc={d} canEdit={canEdit} onPreview={setPreviewing} onDetach={detach} />
            </li>
          ))}
        </ul>
      )}
      <DocumentPreviewDialog doc={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
      <AttachExistingDialog
        open={picking}
        onOpenChange={setPicking}
        target={target}
        onAttached={() => void reload()}
      />
    </Section>
  );
}

function AttachExistingDialog({
  open,
  onOpenChange,
  target,
  onAttached,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AttachmentTarget;
  onAttached: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DocumentFile[] | null>(null);
  const [searching, startSearch] = useTransition();
  const [attaching, setAttaching] = useState<string | null>(null);
  const { field, id } = target;

  const run = useCallback(
    (q: string) =>
      startSearch(async () => {
        const result = await searchAttachableDocuments({ field, id }, q);
        setResults(result.ok ? result.data : []);
        if (!result.ok) toast.error(result.error);
      }),
    [field, id],
  );

  const [openedFor, setOpenedFor] = useState(false);
  if (open !== openedFor) {
    setOpenedFor(open);
    if (open) {
      setQuery("");
      setResults(null);
    }
  }
  useEffect(() => {
    if (open) run("");
  }, [open, run]);

  async function attach(doc: DocumentFile) {
    setAttaching(doc.id);
    const result = await setDocumentLink(doc.id, { field, id }, true);
    setAttaching(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(`Attached ${doc.name}`);
    onAttached();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Attach a file</DialogTitle>
          <DialogDescription>
            Pick a file that&apos;s already in Documents. A file links to one record of each kind, so this replaces any earlier link of the same kind.
          </DialogDescription>
        </DialogHeader>
        <form
          role="search"
          className="relative"
          onSubmit={(e) => {
            e.preventDefault();
            run(query);
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by file name and press Enter"
            aria-label="Search files"
            className="pl-8"
          />
        </form>
        <div className={cn("max-h-80 overflow-y-auto rounded-lg border", searching && "opacity-60")}>
          {results === null ? (
            <div className="flex h-24 items-center justify-center">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No files to attach.{" "}
              <Link href="/documents" className="text-foreground hover:underline">
                Open Documents
              </Link>
            </p>
          ) : (
            <ul className="divide-y">
              {results.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    disabled={attaching !== null}
                    onClick={() => attach(d)}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors enabled:hover:bg-muted/50"
                  >
                    <FileIcon name={d.name} mimeType={d.mime_type} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{d.name}</span>
                      <span className="block text-xs text-muted-foreground">{formatBytes(d.size_bytes)}</span>
                    </span>
                    {attaching === d.id ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
