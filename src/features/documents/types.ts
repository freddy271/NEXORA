/** Row shapes for the tables in 20261219150000_documents.sql. */

export interface DocumentFolder {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentLinks {
  project_id: string | null;
  task_id: string | null;
  company_id: string | null;
  deal_id: string | null;
}

export interface DocumentFile extends DocumentLinks {
  id: string;
  workspace_id: string;
  folder_id: string | null;
  name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
  status: "pending" | "ready";
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export type LinkField = keyof DocumentLinks;

/** One record to list or attach files on, e.g. `{ project_id: "…" }`. */
export type AttachmentTarget = { field: LinkField; id: string };

export interface StorageUsage {
  usedBytes: number;
  limitBytes: number | null;
}

/** What the server hands the browser for each file it may upload. */
export interface UploadTicket {
  id: string;
  path: string;
  name: string;
}
