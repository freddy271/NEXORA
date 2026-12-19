import { z } from "zod";

import { idSchema, optionalId, requiredText } from "../shared/validation";
import { MAX_FILE_BYTES, MAX_FILES_PER_UPLOAD } from "./files";

const folderName = requiredText(120, "Folder name").refine((v) => !/[/\\]/.test(v), {
  error: "Folder names can't contain / or \\",
});

export const folderInputSchema = z.object({
  name: folderName,
  parent_id: optionalId,
});
export type FolderInput = z.input<typeof folderInputSchema>;

export const linksSchema = z.object({
  project_id: optionalId,
  task_id: optionalId,
  company_id: optionalId,
  deal_id: optionalId,
});

export const uploadRequestSchema = z.object({
  folder_id: optionalId,
  links: linksSchema.default({ project_id: null, task_id: null, company_id: null, deal_id: null }),
  files: z
    .array(
      z.object({
        name: requiredText(255, "File name"),
        size: z
          .number()
          .int()
          .min(0)
          .max(MAX_FILE_BYTES, { error: `Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MB` }),
        type: z.string().max(255).optional().default(""),
      }),
    )
    .min(1, { error: "Choose at least one file" })
    .max(MAX_FILES_PER_UPLOAD, { error: `Upload up to ${MAX_FILES_PER_UPLOAD} files at a time` }),
});
export type UploadRequest = z.input<typeof uploadRequestSchema>;

export const documentInputSchema = linksSchema.extend({
  name: requiredText(255, "Name"),
  folder_id: optionalId,
});
export type DocumentInput = z.input<typeof documentInputSchema>;

export const idListSchema = z.array(idSchema).min(1).max(100);
