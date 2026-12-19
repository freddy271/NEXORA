import { z } from "zod";

import { ACTIVITY_TYPE, LIFECYCLE_STAGE } from "../shared/options";
import { optionalDate, optionalId, optionalText, requiredText } from "../shared/validation";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === "" ? null : /^https?:\/\//i.test(v) ? v : `https://${v}`))
  .pipe(z.url({ protocol: /^https?$/, error: "Enter a valid website" }).nullable())
  .nullish()
  .transform((v) => v ?? null);

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(320)
  .transform((v) => (v === "" ? null : v))
  .pipe(z.email({ error: "Enter a valid email address" }).nullable())
  .nullish()
  .transform((v) => v ?? null);

const optionalPhone = z
  .string()
  .trim()
  .max(50)
  .regex(/^[+()\d\s.\-x]*$/i, { error: "Use digits, spaces and + ( ) - only" })
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

export const companyInputSchema = z.object({
  name: requiredText(200, "Company name"),
  domain: optionalText(255),
  industry: optionalText(120),
  phone: optionalPhone,
  website: optionalUrl,
  address: optionalText(1000),
  notes: optionalText(10_000),
  owner_id: optionalId,
});
export type CompanyInput = z.input<typeof companyInputSchema>;

export const contactInputSchema = z.object({
  first_name: requiredText(100, "First name"),
  last_name: optionalText(100),
  email: optionalEmail,
  phone: optionalPhone,
  job_title: optionalText(120),
  company_id: optionalId,
  lifecycle_stage: z.enum(LIFECYCLE_STAGE.values).default("lead"),
  source: optionalText(120),
  notes: optionalText(10_000),
  owner_id: optionalId,
});
export type ContactInput = z.input<typeof contactInputSchema>;

export const dealInputSchema = z.object({
  title: requiredText(200, "Deal name"),
  value: z.coerce
    .number({ error: "Enter an amount" })
    .min(0, { error: "Must be 0 or more" })
    .max(999_999_999_999, { error: "Amount is too large" })
    .transform((v) => Math.round(v * 100) / 100),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, { error: "Use a 3-letter currency code" })
    .default("USD"),
  stage_id: z.uuid({ error: "Choose a stage" }),
  company_id: optionalId,
  contact_id: optionalId,
  expected_close_date: optionalDate,
  notes: optionalText(10_000),
  owner_id: optionalId,
});
export type DealInput = z.input<typeof dealInputSchema>;

export const activityInputSchema = z
  .object({
    type: z.enum(ACTIVITY_TYPE.values).default("note"),
    subject: requiredText(200, "Summary"),
    body: optionalText(10_000),
    occurred_at: z.iso.datetime({ offset: true }).optional(),
    contact_id: optionalId,
    company_id: optionalId,
    deal_id: optionalId,
    project_id: optionalId,
  })
  .refine((a) => a.contact_id || a.company_id || a.deal_id || a.project_id, {
    error: "Link the activity to a contact, company, deal or project",
  });
export type ActivityInput = z.input<typeof activityInputSchema>;
