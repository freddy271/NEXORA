import type { DocumentFolder } from "./types";

/** Folders from the top level down to `id` (inclusive). Cycle-safe. */
export function folderPath(folders: readonly DocumentFolder[], id: string | null): DocumentFolder[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: DocumentFolder[] = [];
  const seen = new Set<string>();
  let current = id ? byId.get(id) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return path;
}

/** Every folder as "Parent / Child" for pickers, sorted by that label. */
export function folderOptions(folders: readonly DocumentFolder[]): { value: string; label: string }[] {
  return folders
    .map((f) => ({
      value: f.id,
      label: folderPath(folders, f.id)
        .map((p) => p.name)
        .join(" / "),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
