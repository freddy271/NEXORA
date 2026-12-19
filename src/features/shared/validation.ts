import { z } from "zod";

/** Empty strings from form inputs become null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Must be ${max} characters or fewer` })
    .transform((v) => (v === "" ? null : v))
    .nullish()
    .transform((v) => v ?? null);

export const requiredText = (max: number, label = "This field") =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, { error: `${label} is required` })
    .max(max, { error: `Must be ${max} characters or fewer` });

export const optionalId = z
  .union([z.uuid(), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

export const optionalDate = z
  .union([z.iso.date({ error: "Enter a valid date" }), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

export const optionalDateTime = z
  .union([z.iso.datetime({ offset: true, error: "Enter a valid date and time" }), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

export const optionalMoney = z
  .union([z.literal(""), z.null(), z.coerce.number().min(0, { error: "Must be 0 or more" }).max(999_999_999_999)])
  .optional()
  .transform((v) => (v === "" || v === undefined || v === null ? null : Math.round(v * 100) / 100));

export const idSchema = z.uuid({ error: "Invalid id" });
