/**
 * File rules shared by the browser and the server. Keep MAX_FILE_BYTES in
 * sync with the "documents" bucket and documents.size_bytes check in
 * supabase/migrations/20261219150000_documents.sql.
 */

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 20;
/** Text previews read at most this much of a file. */
export const TEXT_PREVIEW_BYTES = 200 * 1024;

export type FileKind = "image" | "pdf" | "text" | "spreadsheet" | "document" | "presentation" | "archive" | "audio" | "video" | "other";

const EXTENSION_KIND: Record<string, FileKind> = {
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", avif: "image", svg: "image", heic: "image",
  pdf: "pdf",
  txt: "text", md: "text", csv: "text", tsv: "text", json: "text", log: "text", xml: "text", yaml: "text", yml: "text",
  xls: "spreadsheet", xlsx: "spreadsheet", ods: "spreadsheet", numbers: "spreadsheet",
  doc: "document", docx: "document", odt: "document", rtf: "document", pages: "document",
  ppt: "presentation", pptx: "presentation", odp: "presentation", key: "presentation",
  zip: "archive", rar: "archive", "7z": "archive", gz: "archive", tar: "archive",
  mp3: "audio", wav: "audio", m4a: "audio", ogg: "audio",
  mp4: "video", mov: "video", webm: "video", mkv: "video",
};

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function fileKind(name: string, mimeType?: string | null): FileKind {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("text/") || mime === "application/json") return "text";
  return EXTENSION_KIND[fileExtension(name)] ?? "other";
}

/** Kinds the in-app viewer can show. HEIC doesn't render in most browsers. */
export function previewKind(name: string, mimeType?: string | null): "image" | "pdf" | "text" | "audio" | "video" | null {
  const kind = fileKind(name, mimeType);
  if (kind === "image") return fileExtension(name) === "heic" ? null : "image";
  if (kind === "pdf" || kind === "text" || kind === "audio" || kind === "video") return kind;
  return null;
}

/**
 * A storage-safe object name. The original name is kept in the database row;
 * the object key only needs to be valid and recognisable.
 */
export function storageFileName(name: string): string {
  const ext = fileExtension(name);
  const base = (ext ? name.slice(0, -(ext.length + 1)) : name)
    .normalize("NFKD")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/^[.\-]+/, "")
    .slice(0, 80);
  const safeExt = ext.replace(/[^a-z0-9]/g, "").slice(0, 10);
  return `${base || "file"}${safeExt ? `.${safeExt}` : ""}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, "")} ${units[unit]}`;
}
