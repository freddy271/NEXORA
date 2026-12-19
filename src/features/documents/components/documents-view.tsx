"use client";

import { ChevronRight, Folder, FolderOpen, FolderPlus, MoreHorizontal, Pencil, Search, SearchX, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

import { ConfirmDelete } from "../../shared/components/confirm-delete";
import { EmptyState } from "../../shared/components/empty-state";
import { MemberAvatar, memberName } from "../../shared/components/member-avatar";
import { RelativeTime } from "../../shared/components/relative-time";
import type { Lookups } from "../../shared/types";
import { deleteDocument, deleteFolder } from "../actions";
import { formatBytes } from "../files";
import { folderPath } from "../folders";
import type { DocumentFile, DocumentFolder, StorageUsage } from "../types";
import { DocumentEditDialog } from "./document-edit-dialog";
import { DocumentPreviewDialog } from "./document-preview-dialog";
import { DocumentRowMenu } from "./document-row-menu";
import { FileIcon } from "./file-icon";
import { FolderDialog } from "./folder-dialog";
import { UploadList } from "./upload-list";
import { useDocumentUpload } from "./use-upload";

export type DocumentsLookups = Pick<Lookups, "projects" | "companies" | "deals" | "members"> & {
  tasks: { id: string; title: string }[];
};

export function DocumentsView({
  folders,
  documents,
  folderId,
  search,
  usage,
  lookups,
  canEdit,
  hasCrm,
}: {
  folders: DocumentFolder[];
  documents: DocumentFile[];
  folderId: string | null;
  search: string;
  usage: StorageUsage;
  lookups: DocumentsLookups;
  canEdit: boolean;
  hasCrm: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(search);
  const [navigating, startNavigation] = useTransition();
  const [dragging, setDragging] = useState(false);
  const [folderDialog, setFolderDialog] = useState<{ open: boolean; folder: DocumentFolder | null }>({ open: false, folder: null });
  const [deletingFolder, setDeletingFolder] = useState<DocumentFolder | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<DocumentFile | null>(null);
  const [previewing, setPreviewing] = useState<DocumentFile | null>(null);
  const [editing, setEditing] = useState<DocumentFile | null>(null);
  const { upload, items, clear, uploading } = useDocumentUpload({ folderId });

  const path = useMemo(() => folderPath(folders, folderId), [folders, folderId]);
  const subfolders = useMemo(() => (search ? [] : folders.filter((f) => f.parent_id === folderId)), [folders, folderId, search]);
  const subfolderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of folders) if (f.parent_id) counts.set(f.parent_id, (counts.get(f.parent_id) ?? 0) + 1);
    return counts;
  }, [folders]);
  const names = useMemo(
    () => ({
      projects: new Map(lookups.projects.map((p) => [p.id, p.name])),
      companies: new Map(lookups.companies.map((c) => [c.id, c.name])),
      deals: new Map(lookups.deals.map((d) => [d.id, d.title])),
      tasks: new Map(lookups.tasks.map((t) => [t.id, t.title])),
      members: new Map(lookups.members.map((m) => [m.user_id, m])),
    }),
    [lookups],
  );

  const href = (next: { folder?: string | null; q?: string }) => {
    const params = new URLSearchParams();
    const f = next.folder === undefined ? folderId : next.folder;
    if (f) params.set("folder", f);
    if (next.q) params.set("q", next.q);
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    startNavigation(() => router.replace(href({ folder: query.trim() ? null : folderId, q: query.trim() })));
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (!canEdit) return;
    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
  }

  const usedPct = usage.limitBytes ? Math.min(100, (usage.usedBytes / usage.limitBytes) * 100) : 0;
  const current = path.at(-1) ?? null;

  return (
    <div
      className="relative flex flex-col gap-4"
      onDragOver={(e) => {
        if (!canEdit || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <nav aria-label="Folders" className="flex min-w-0 flex-1 items-center gap-1 text-sm">
          <Link href={href({ folder: null, q: "" })} className={cn("shrink-0 rounded px-1 py-0.5 hover:bg-muted", !current && !search && "font-medium")}>
            All files
          </Link>
          {search ? (
            <>
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">Results for “{search}”</span>
            </>
          ) : (
            path.map((f, i) => (
              <span key={f.id} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                {i === path.length - 1 ? (
                  <span className="truncate font-medium">{f.name}</span>
                ) : (
                  <Link href={href({ folder: f.id })} className="truncate rounded px-1 py-0.5 hover:bg-muted">
                    {f.name}
                  </Link>
                )}
              </span>
            ))
          )}
        </nav>
        <form onSubmit={submitSearch} className="relative md:w-64" role="search">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all files"
            aria-label="Search all files"
            className="pl-8"
          />
        </form>
        {canEdit ? (
          <div className="flex gap-2">
            {!search ? (
              <Button variant="outline" onClick={() => setFolderDialog({ open: true, folder: null })}>
                <FolderPlus /> New folder
              </Button>
            ) : null}
            <Button onClick={() => fileInput.current?.click()} disabled={uploading}>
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
          </div>
        ) : null}
      </div>

      <UploadList items={items} onClear={clear} />

      {subfolders.length ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {subfolders.map((f) => (
            <div key={f.id} className="group relative flex items-center rounded-xl border bg-card transition-colors hover:bg-muted/40">
              <Link href={href({ folder: f.id })} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
                <Folder className="size-5 shrink-0 fill-amber-400/25 text-amber-500" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{f.name}</span>
                  {subfolderCounts.get(f.id) ? (
                    <span className="block text-xs text-muted-foreground">
                      {subfolderCounts.get(f.id)} {subfolderCounts.get(f.id) === 1 ? "folder" : "folders"}
                    </span>
                  ) : null}
                </span>
              </Link>
              {canEdit ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${f.name}`} className="mr-1.5 text-muted-foreground">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setFolderDialog({ open: true, folder: f })}>
                      <Pencil /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeletingFolder(f)}>
                      <Trash2 /> Delete folder
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {documents.length === 0 ? (
        search ? (
          <EmptyState icon={SearchX} title="No files found" description={`No file names match “${search}”.`} />
        ) : subfolders.length ? null : (
          <EmptyState
            icon={current ? FolderOpen : Upload}
            title={current ? "This folder is empty" : "No files yet"}
            description={
              canEdit
                ? "Drag files here or upload contracts, receipts and anything else you work with. Up to 50 MB per file."
                : "Files your team uploads will appear here."
            }
            action={
              canEdit ? (
                <Button variant="outline" onClick={() => fileInput.current?.click()}>
                  <Upload /> Upload files
                </Button>
              ) : null
            }
          />
        )
      ) : (
        <div className={cn("overflow-hidden rounded-xl border bg-card transition-opacity", navigating && "opacity-60")}>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-full pl-4">Name</TableHead>
                <TableHead className="hidden min-w-40 md:table-cell">Linked to</TableHead>
                <TableHead className="hidden w-24 text-right sm:table-cell">Size</TableHead>
                <TableHead className="hidden lg:table-cell">Uploaded by</TableHead>
                <TableHead className="hidden xl:table-cell">Added</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((d) => {
                const links = [
                  d.project_id && names.projects.get(d.project_id) ? { href: `/projects/${d.project_id}`, label: names.projects.get(d.project_id)! } : null,
                  d.company_id && names.companies.get(d.company_id) ? { href: `/crm/companies/${d.company_id}`, label: names.companies.get(d.company_id)! } : null,
                  d.deal_id && names.deals.get(d.deal_id) ? { href: "/crm?tab=pipeline", label: names.deals.get(d.deal_id)! } : null,
                  d.task_id && names.tasks.get(d.task_id) ? { href: "/tasks", label: names.tasks.get(d.task_id)! } : null,
                ].filter((l): l is { href: string; label: string } => Boolean(l));
                const inFolder = search && d.folder_id ? folders.find((f) => f.id === d.folder_id) : undefined;
                return (
                  <TableRow key={d.id} className="cursor-pointer" onClick={() => setPreviewing(d)}>
                    <TableCell className="max-w-0 pl-4">
                      <div className="flex items-center gap-3">
                        <FileIcon name={d.name} mimeType={d.mime_type} />
                        <div className="min-w-0">
                          <p className="truncate font-medium" title={d.name}>
                            {d.name}
                          </p>
                          {inFolder ? (
                            <p className="truncate text-xs text-muted-foreground">in {inFolder.name}</p>
                          ) : (
                            <p className="text-xs text-muted-foreground sm:hidden">{formatBytes(d.size_bytes)}</p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {links.length ? (
                        <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                          {links.map((l) => (
                            <Link
                              key={l.href + l.label}
                              href={l.href}
                              className="max-w-40 truncate rounded-md border bg-muted/40 px-1.5 py-0.5 text-xs text-muted-foreground hover:text-foreground"
                            >
                              {l.label}
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                      {formatBytes(d.size_bytes)}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {d.uploaded_by && names.members.get(d.uploaded_by) ? (
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <MemberAvatar member={names.members.get(d.uploaded_by)} />
                          <span className="truncate">{memberName(names.members.get(d.uploaded_by))}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground xl:table-cell">
                      <RelativeTime value={d.created_at} />
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <DocumentRowMenu doc={d} canEdit={canEdit} onPreview={setPreviewing} onEdit={setEditing} onDelete={setDeletingDoc} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {usage.limitBytes ? (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div
            className="h-1.5 w-32 overflow-hidden rounded-full bg-muted"
            role="meter"
            aria-label="Storage used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(usedPct)}
          >
            <div className={cn("h-full rounded-full", usedPct > 90 ? "bg-amber-500" : "bg-primary")} style={{ width: `${Math.max(usedPct, usage.usedBytes ? 1 : 0)}%` }} />
          </div>
          <span className="tabular-nums">
            {formatBytes(usage.usedBytes)} of {formatBytes(usage.limitBytes)} used
          </span>
          {usedPct > 80 ? (
            <Link href="/settings/billing" className="text-foreground hover:underline">
              Get more storage
            </Link>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground tabular-nums">{formatBytes(usage.usedBytes)} used</p>
      )}

      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80 backdrop-blur-[1px]">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Upload className="size-4" /> Drop to upload{current ? ` to ${current.name}` : ""}
          </p>
        </div>
      ) : null}

      <FolderDialog
        open={folderDialog.open}
        onOpenChange={(open) => setFolderDialog((s) => ({ ...s, open }))}
        folder={folderDialog.folder}
        parentId={folderId}
      />
      <DocumentPreviewDialog doc={previewing} onOpenChange={(o) => !o && setPreviewing(null)} />
      <DocumentEditDialog doc={editing} onOpenChange={(o) => !o && setEditing(null)} folders={folders} lookups={lookups} hasCrm={hasCrm} />
      <ConfirmDelete
        open={Boolean(deletingFolder)}
        onOpenChange={(o) => !o && setDeletingFolder(null)}
        title="Delete folder?"
        description={
          <>
            <span className="font-medium text-foreground">{deletingFolder?.name}</span> will be deleted. Its files and subfolders move up
            one level; nothing inside is deleted.
          </>
        }
        onConfirm={async () => {
          if (!deletingFolder) return;
          const result = await deleteFolder(deletingFolder.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Folder deleted");
        }}
      />
      <ConfirmDelete
        open={Boolean(deletingDoc)}
        onOpenChange={(o) => !o && setDeletingDoc(null)}
        title="Delete file?"
        description={
          <>
            <span className="font-medium text-foreground">{deletingDoc?.name}</span> will be permanently deleted for everyone in this
            workspace, including where it&apos;s attached.
          </>
        }
        onConfirm={async () => {
          if (!deletingDoc) return;
          const result = await deleteDocument(deletingDoc.id);
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("File deleted");
        }}
      />
    </div>
  );
}
