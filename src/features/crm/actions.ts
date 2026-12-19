"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { fail, fromDbError, fromZodError, ok, type ActionResult } from "../shared/action-result";
import { checkFeature } from "../shared/billing";
import { canWrite, getModuleContext, type ModuleContext } from "../shared/context";
import type { Activity, Company, Contact, Deal } from "../shared/types";
import { idSchema } from "../shared/validation";
import {
  activityInputSchema,
  companyInputSchema,
  contactInputSchema,
  dealInputSchema,
  type ActivityInput,
  type CompanyInput,
  type ContactInput,
  type DealInput,
} from "./schema";

const NO_PERMISSION = "You have view-only access to this workspace.";

function revalidateCrm(paths: (string | false | null | undefined)[] = []) {
  revalidatePath("/crm");
  revalidatePath("/dashboard");
  for (const p of paths) if (p) revalidatePath(p);
}

async function writerContext(): Promise<ModuleContext | null> {
  const ctx = await getModuleContext();
  return canWrite(ctx.role) ? ctx : null;
}

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------

export async function createCompany(input: CompanyInput): Promise<ActionResult<Company>> {
  const parsed = companyInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("companies")
    .insert({ ...parsed.data, owner_id: parsed.data.owner_id ?? ctx.userId, workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return fromDbError(error, "company");
  revalidateCrm();
  return ok(data as Company);
}

export async function updateCompany(id: string, input: CompanyInput): Promise<ActionResult<Company>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = companyInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid company.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("companies")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return fromDbError(error, "company");
  revalidateCrm([`/crm/companies/${id}`, "/projects", "/tasks"]);
  return ok(data as Company);
}

export async function deleteCompany(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid company.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("companies")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id")
    .maybeSingle();
  if (error) return fromDbError(error, "company");
  if (!data) return fail("This company was not found or was already deleted.");
  revalidateCrm(["/projects", "/tasks"]);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

export async function createContact(input: ContactInput): Promise<ActionResult<Contact>> {
  const parsed = contactInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("contacts")
    .insert({ ...parsed.data, owner_id: parsed.data.owner_id ?? ctx.userId, workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return fromDbError(error, "contact");
  revalidateCrm([data.company_id && `/crm/companies/${data.company_id}`]);
  return ok(data as Contact);
}

export async function updateContact(id: string, input: ContactInput): Promise<ActionResult<Contact>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = contactInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid contact.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("contacts")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return fromDbError(error, "contact");
  revalidateCrm([`/crm/contacts/${id}`, data.company_id && `/crm/companies/${data.company_id}`, "/tasks"]);
  return ok(data as Contact);
}

export async function deleteContact(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid contact.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("contacts")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, company_id")
    .maybeSingle();
  if (error) return fromDbError(error, "contact");
  if (!data) return fail("This contact was not found or was already deleted.");
  revalidateCrm([data.company_id && `/crm/companies/${data.company_id}`, "/tasks"]);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------

export async function createDeal(input: DealInput): Promise<ActionResult<Deal>> {
  const parsed = dealInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data: first } = await ctx.supabase
    .from("deals")
    .select("position")
    .eq("workspace_id", ctx.workspaceId)
    .eq("stage_id", parsed.data.stage_id)
    .order("position")
    .limit(1)
    .maybeSingle();

  const { data, error } = await ctx.supabase
    .from("deals")
    .insert({
      ...parsed.data,
      owner_id: parsed.data.owner_id ?? ctx.userId,
      workspace_id: ctx.workspaceId,
      position: (first?.position ?? 1024) - 1024,
    })
    .select()
    .single();
  if (error) return fromDbError(error, "deal");
  revalidateCrm([
    data.company_id && `/crm/companies/${data.company_id}`,
    data.contact_id && `/crm/contacts/${data.contact_id}`,
  ]);
  return ok({ ...(data as Deal), value: Number(data.value) });
}

export async function updateDeal(id: string, input: DealInput): Promise<ActionResult<Deal>> {
  const parsedId = idSchema.safeParse(id);
  const parsed = dealInputSchema.safeParse(input);
  if (!parsedId.success) return fail("Invalid deal.");
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("deals")
    .update(parsed.data)
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return fromDbError(error, "deal");
  revalidateCrm([
    data.company_id && `/crm/companies/${data.company_id}`,
    data.contact_id && `/crm/contacts/${data.contact_id}`,
  ]);
  return ok({ ...(data as Deal), value: Number(data.value) });
}

const moveDealSchema = z.object({ id: z.uuid(), stage_id: z.uuid(), position: z.number().finite() });

export async function moveDeal(input: { id: string; stage_id: string; position: number }): Promise<ActionResult<Deal>> {
  const parsed = moveDealSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid move.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  const locked = await checkFeature("crm");
  if (locked) return locked;

  const { data, error } = await ctx.supabase
    .from("deals")
    .update({ stage_id: parsed.data.stage_id, position: parsed.data.position })
    .eq("id", parsed.data.id)
    .eq("workspace_id", ctx.workspaceId)
    .select()
    .single();
  if (error) return fromDbError(error, "deal");
  revalidateCrm();
  return ok({ ...(data as Deal), value: Number(data.value) });
}

export async function deleteDeal(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid deal.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("deals")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, company_id, contact_id")
    .maybeSingle();
  if (error) return fromDbError(error, "deal");
  if (!data) return fail("This deal was not found or was already deleted.");
  revalidateCrm([
    data.company_id && `/crm/companies/${data.company_id}`,
    data.contact_id && `/crm/contacts/${data.contact_id}`,
    "/tasks",
  ]);
  return ok(null);
}

// ---------------------------------------------------------------------------
// Activities (interaction history)
// ---------------------------------------------------------------------------

function activityPaths(a: Pick<Activity, "contact_id" | "company_id" | "project_id">) {
  return [
    a.contact_id && `/crm/contacts/${a.contact_id}`,
    a.company_id && `/crm/companies/${a.company_id}`,
    a.project_id && `/projects/${a.project_id}`,
  ];
}

export async function createActivity(input: ActivityInput): Promise<ActionResult<Activity>> {
  const parsed = activityInputSchema.safeParse(input);
  if (!parsed.success) return fromZodError(parsed.error);
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);
  if (parsed.data.contact_id || parsed.data.company_id || parsed.data.deal_id) {
    const locked = await checkFeature("crm");
    if (locked) return locked;
  }

  const values = { ...parsed.data };
  // An interaction with a contact also belongs to their company's history.
  if (values.contact_id && !values.company_id) {
    const { data: contact } = await ctx.supabase
      .from("contacts")
      .select("company_id")
      .eq("workspace_id", ctx.workspaceId)
      .eq("id", values.contact_id)
      .maybeSingle();
    values.company_id = contact?.company_id ?? null;
  }

  const { data, error } = await ctx.supabase
    .from("activities")
    .insert({ ...values, occurred_at: values.occurred_at ?? new Date().toISOString(), workspace_id: ctx.workspaceId })
    .select()
    .single();
  if (error) return fromDbError(error, "activity");
  revalidateCrm(activityPaths(data as Activity));
  return ok(data as Activity);
}

export async function deleteActivity(id: string): Promise<ActionResult<null>> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return fail("Invalid activity.");
  const ctx = await writerContext();
  if (!ctx) return fail(NO_PERMISSION);

  const { data, error } = await ctx.supabase
    .from("activities")
    .delete()
    .eq("id", parsedId.data)
    .eq("workspace_id", ctx.workspaceId)
    .select("contact_id, company_id, project_id")
    .maybeSingle();
  if (error) return fromDbError(error, "activity");
  if (!data) return fail("This activity was not found or was already deleted.");
  revalidateCrm(activityPaths(data));
  return ok(null);
}
