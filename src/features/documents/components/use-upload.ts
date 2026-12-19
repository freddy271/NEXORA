"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";

import { cancelUploads, finalizeUploads, prepareUploads } from "../actions";
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD, formatBytes } from "../files";
import type { DocumentFile, DocumentLinks, UploadTicket } from "../types";

export type UploadItem = { key: string; name: string; size: number; state: "uploading" | "done" | "error"; error?: string };

const CONCURRENCY = 3;

/**
 * Upload files in three steps: the server reserves a row (and checks the
 * plan's storage), the browser sends the bytes straight to Supabase Storage,
 * then the server confirms the stored size and marks the file ready.
 */
export function useDocumentUpload({
  folderId = null,
  links,
  onUploaded,
}: {
  folderId?: string | null;
  links?: Partial<DocumentLinks>;
  onUploaded?: (docs: DocumentFile[]) => void;
}) {
  const router = useRouter();
  const [items, setItems] = useState<UploadItem[]>([]);
  const uploading = items.some((i) => i.state === "uploading");

  const upload = useCallback(
    async (fileList: FileList | File[]) => {
      const all = Array.from(fileList);
      if (!all.length) return;
      const tooBig = all.filter((f) => f.size > MAX_FILE_BYTES);
      const files = all.filter((f) => f.size <= MAX_FILE_BYTES).slice(0, MAX_FILES_PER_UPLOAD);
      if (tooBig.length) {
        toast.error(
          tooBig.length === 1
            ? `${tooBig[0]!.name} is larger than ${formatBytes(MAX_FILE_BYTES)}.`
            : `${tooBig.length} files are larger than ${formatBytes(MAX_FILE_BYTES)}.`,
        );
      }
      if (all.length - tooBig.length > MAX_FILES_PER_UPLOAD) {
        toast.message(`Uploading the first ${MAX_FILES_PER_UPLOAD} files. Add the rest in another batch.`);
      }
      if (!files.length) return;

      const batch = files.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, size: f.size }));
      setItems((prev) => [...prev.filter((p) => p.state === "uploading"), ...batch.map((b) => ({ ...b, state: "uploading" as const }))]);
      const mark = (key: string, patch: Partial<UploadItem>) =>
        setItems((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
      const failAll = (error: string) => {
        for (const b of batch) mark(b.key, { state: "error", error });
      };

      let tickets: UploadTicket[];
      try {
        const prepared = await prepareUploads({
          folder_id: folderId,
          links: { project_id: null, task_id: null, company_id: null, deal_id: null, ...links },
          files: files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
        });
        if (!prepared.ok) {
          toast.error(prepared.error);
          failAll(prepared.error);
          return;
        }
        tickets = prepared.data;
      } catch (error) {
        console.error(error);
        toast.error("Could not start the upload. Check your connection and try again.");
        failAll("Upload failed");
        return;
      }

      const supabase = createClient();
      const uploaded: string[] = [];
      const failed: string[] = [];
      let next = 0;
      async function worker() {
        while (next < tickets.length) {
          const index = next++;
          const ticket = tickets[index]!;
          const file = files[index]!;
          const { error } = await supabase.storage
            .from("documents")
            .upload(ticket.path, file, { contentType: file.type || "application/octet-stream", upsert: false });
          if (error) {
            console.error("[documents] upload:", error.message);
            failed.push(ticket.id);
            mark(batch[index]!.key, { state: "error", error: "Upload failed" });
          } else {
            uploaded.push(ticket.id);
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, tickets.length) }, worker));

      if (failed.length) void cancelUploads(failed).catch(() => undefined);
      if (!uploaded.length) {
        toast.error("Upload failed. Please try again.");
        return;
      }

      try {
        const result = await finalizeUploads(uploaded);
        if (!result.ok) {
          toast.error(result.error);
          for (const id of uploaded) mark(batch[tickets.findIndex((t) => t.id === id)]!.key, { state: "error", error: result.error });
          return;
        }
        const doneIds = new Set(result.data.done.map((d) => d.id));
        for (const id of uploaded) {
          const key = batch[tickets.findIndex((t) => t.id === id)]!.key;
          mark(key, doneIds.has(id) ? { state: "done" } : { state: "error", error: "Not saved" });
        }
        const count = result.data.done.length;
        if (count) toast.success(count === 1 ? `Uploaded ${result.data.done[0]!.name}` : `Uploaded ${count} files`);
        if (result.data.failed.length) toast.error(`${result.data.failed.length} files could not be saved.`);
        onUploaded?.(result.data.done);
        router.refresh();
      } catch (error) {
        console.error(error);
        toast.error("Something went wrong while saving the upload.");
      }
    },
    [folderId, links, onUploaded, router],
  );

  const clear = useCallback(() => setItems((prev) => prev.filter((p) => p.state === "uploading")), []);

  return { upload, items, uploading, clear };
}
