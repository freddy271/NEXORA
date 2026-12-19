import "server-only";

import type { ModuleContext } from "../shared/context";
import type { Activity, Company, Contact, Deal, DealStage } from "../shared/types";

const COMPANY_COLUMNS =
  "id, workspace_id, name, domain, industry, phone, website, address, notes, owner_id, created_at, updated_at";
const CONTACT_COLUMNS =
  "id, workspace_id, company_id, first_name, last_name, email, phone, job_title, lifecycle_stage, source, notes, owner_id, created_at, updated_at";
const DEAL_COLUMNS =
  "id, workspace_id, stage_id, company_id, contact_id, title, value, currency, expected_close_date, closed_at, position, notes, owner_id, created_at, updated_at";
const ACTIVITY_COLUMNS =
  "id, workspace_id, type, subject, body, occurred_at, contact_id, company_id, deal_id, project_id, created_by, created_at";

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Failed to load ${what}: ${result.error.message}`);
  return result.data as T;
}

const normalizeDeal = (d: Deal): Deal => ({ ...d, value: Number(d.value) });

export async function listCompanies({ supabase, workspaceId }: ModuleContext) {
  const res = await supabase.from("companies").select(COMPANY_COLUMNS).eq("workspace_id", workspaceId).order("name").limit(2000);
  return (must(res, "companies") ?? []) as Company[];
}

export async function getCompany({ supabase, workspaceId }: ModuleContext, id: string) {
  const res = await supabase.from("companies").select(COMPANY_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  return must(res, "company") as Company | null;
}

export async function listContacts({ supabase, workspaceId }: ModuleContext, { companyId }: { companyId?: string } = {}) {
  let q = supabase.from("contacts").select(CONTACT_COLUMNS).eq("workspace_id", workspaceId);
  if (companyId) q = q.eq("company_id", companyId);
  const res = await q.order("created_at", { ascending: false }).limit(2000);
  return (must(res, "contacts") ?? []) as Contact[];
}

export async function getContact({ supabase, workspaceId }: ModuleContext, id: string) {
  const res = await supabase.from("contacts").select(CONTACT_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  return must(res, "contact") as Contact | null;
}

export async function listDealStages({ supabase, workspaceId }: ModuleContext) {
  const res = await supabase
    .from("deal_stages")
    .select("id, workspace_id, name, position, probability, is_won, is_lost")
    .eq("workspace_id", workspaceId)
    .order("position");
  return (must(res, "pipeline stages") ?? []) as DealStage[];
}

export async function listDeals(
  { supabase, workspaceId }: ModuleContext,
  { companyId, contactId }: { companyId?: string; contactId?: string } = {},
) {
  let q = supabase.from("deals").select(DEAL_COLUMNS).eq("workspace_id", workspaceId);
  if (companyId) q = q.eq("company_id", companyId);
  if (contactId) q = q.eq("contact_id", contactId);
  const res = await q.order("position").order("created_at", { ascending: false }).limit(2000);
  return ((must(res, "deals") ?? []) as Deal[]).map(normalizeDeal);
}

export async function listActivities(
  { supabase, workspaceId }: ModuleContext,
  filter: { contactId?: string; companyId?: string; dealId?: string; projectId?: string; limit?: number } = {},
) {
  let q = supabase.from("activities").select(ACTIVITY_COLUMNS).eq("workspace_id", workspaceId);
  if (filter.contactId) q = q.eq("contact_id", filter.contactId);
  if (filter.companyId) q = q.eq("company_id", filter.companyId);
  if (filter.dealId) q = q.eq("deal_id", filter.dealId);
  if (filter.projectId) q = q.eq("project_id", filter.projectId);
  const res = await q.order("occurred_at", { ascending: false }).limit(filter.limit ?? 200);
  return (must(res, "activity") ?? []) as Activity[];
}
