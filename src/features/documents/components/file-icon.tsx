import {
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Presentation,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { fileKind, type FileKind } from "../files";

const KIND_STYLE: Record<FileKind, { icon: LucideIcon; className: string }> = {
  pdf: { icon: FileText, className: "bg-red-500/10 text-red-600 dark:text-red-400" },
  image: { icon: FileImage, className: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  text: { icon: FileText, className: "bg-slate-500/10 text-slate-600 dark:text-slate-300" },
  spreadsheet: { icon: FileSpreadsheet, className: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  document: { icon: FileText, className: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  presentation: { icon: Presentation, className: "bg-orange-500/10 text-orange-600 dark:text-orange-400" },
  archive: { icon: FileArchive, className: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  audio: { icon: FileAudio, className: "bg-pink-500/10 text-pink-600 dark:text-pink-400" },
  video: { icon: FileVideo, className: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" },
  other: { icon: File, className: "bg-muted text-muted-foreground" },
};

export function FileIcon({ name, mimeType, className }: { name: string; mimeType?: string | null; className?: string }) {
  const { icon: Icon, className: tone } = KIND_STYLE[fileKind(name, mimeType)];
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", tone, className)} aria-hidden>
      <Icon className="size-4" />
    </span>
  );
}
