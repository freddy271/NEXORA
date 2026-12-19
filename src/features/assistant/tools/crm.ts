import "server-only";

import { z } from "zod";

import { createActivity } from "../../crm/actions";
import { listDealStages } from "../../crm/queries";
import { fullName } from "../../shared/format";
import { ACTIVITY_TYPE, LIFECYCLE_STAGE } from "../../shared/options";
import type { Company, Contact, Deal, DealStage } from "../../shared/types";
import { describeTasks } from "./tasks";
import { defineTool, likePattern, limitInput, memberName, plural, searchText, throwOnError, ToolError, truncate, type ToolContext } from "./define";

const contactLink = (id: string) => `/crm/contacts/${id}`;
const companyLink = (id: string) => `/crm/companies/${id}`;

async function namesFor(ctx: ToolContext, companyIds: (string | null)[], contactIds: (string | null)[]) {
  const ids = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => Boolean(x)))];
  const [companies, contacts] = await Promise.all([
    ids(companyIds).length
      ? ctx.supabase.from("companies").select("id, name").eq("workspace_id", ctx.workspaceId).in("id", ids(companyIds))
      : Promise.resolve({ data: [], error: null }),
    ids(contactIds).length
      ? ctx.supabase
          .from("contacts")
          .select("id, first_name, last_name")
          .eq("workspace_id", ctx.workspaceId)
          .in("id", ids(contactIds))
      : Promise.resolve({ data: [], error: null }),
  ]);
  return {
    company: new Map((throwOnError(companies, "companies") ?? []).map((c) => [c.id as string, c.name as string])),
    contact: new Map(
      (throwOnError(contacts, "contacts") ?? []).map((c) => [
        c.id as string,
        fullName(c.first_name as string, c.last_name as string | null),
      ]),
    ),
  };
}

function describeContact(ctx: ToolContext, c: Contact, company: string | null) {
  return {
    id: c.id,
    name: fullName(c.first_name, c.last_name),
    email: c.email,
    phone: c.phone,
    job_title: c.job_title,
    lifecycle_stage: c.lifecycle_stage,
    source: c.source,
    company: c.company_id ? { id: c.company_id, name: company } : null,
    owner: memberName(ctx.members, c.owner_id),
    created_at: c.created_at,
    notes: truncate(c.notes),
    link: contactLink(c.id),
  };
}

function dealState(stage: DealStage | undefined) {
  if (!stage) return "unknown";
  return stage.is_won ? "won" : stage.is_lost ? "lost" : "open";
}

function describeDeal(
  ctx: ToolContext,
  d: Deal,
  stages: Map<string, DealStage>,
  names: Awaited<ReturnType<typeof namesFor>>,
) {
  const stage = stages.get(d.stage_id);
  return {
    id: d.id,
    title: d.title,
    value: Number(d.value),
    currency: d.currency,
    stage: stage?.name ?? null,
    state: dealState(stage),
    win_probability_percent: stage?.probability ?? null,
    expected_close_date: d.expected_close_date,
    closed_at: d.closed_at,
    company: d.company_id ? { id: d.company_id, name: names.company.get(d.company_id) ?? null, link: companyLink(d.company_id) } : null,
    contact: d.contact_id ? { id: d.contact_id, name: names.contact.get(d.contact_id) ?? null, link: contactLink(d.contact_id) } : null,
    owner: memberName(ctx.members, d.owner_id),
    notes: truncate(d.notes),
  };
}

export const searchContacts = defineTool({
  name: "search_contacts",
  label: "Searching contacts",
  kind: "read",
  feature: "crm",
  description:
    "Find CRM contacts (people) by name, email, job title, lifecycle stage (lead, prospect, customer, churned) or company. " +
    "Leads are contacts with lifecycle stage lead.",
  input: z.object({
    query: searchText,
    lifecycle_stage: z.array(z.enum(LIFECYCLE_STAGE.values)).optional(),
    company_id: z.uuid().optional(),
    created_after: z.iso.date().optional().describe("Added on or after this date (YYYY-MM-DD)."),
    limit: limitInput(100, 25),
  }),
  async run(ctx, input) {
    let q = ctx.supabase
      .from("contacts")
      .select("*", { count: "exact" })
      .eq("workspace_id", ctx.workspaceId);
    if (input.lifecycle_stage?.length) q = q.in("lifecycle_stage", input.lifecycle_stage);
    if (input.company_id) q = q.eq("company_id", input.company_id);
    if (input.created_after) q = q.gte("created_at", `${input.created_after}T00:00:00Z`);
    const pattern = likePattern(input.query);
    if (pattern) {
      q = q.or(
        `first_name.ilike.${pattern},last_name.ilike.${pattern},email.ilike.${pattern},job_title.ilike.${pattern}`,
      );
    }
    const res = await q.order("created_at", { ascending: false }).limit(input.limit);
    const rows = (throwOnError(res, "contacts") ?? []) as Contact[];
    const names = await namesFor(
      ctx,
      rows.map((c) => c.company_id),
      [],
    );
    const total = res.count ?? rows.length;
    return {
      summary: `Found ${plural(total, "contact")}`,
      href: "/crm",
      data: {
        total,
        contacts: rows.map((c) => describeContact(ctx, c, c.company_id ? (names.company.get(c.company_id) ?? null) : null)),
      },
    };
  },
});

export const searchCompanies = defineTool({
  name: "search_companies",
  label: "Searching companies",
  kind: "read",
  feature: "crm",
  description: "Find CRM companies (clients and accounts) by name, domain or industry.",
  input: z.object({ query: searchText, limit: limitInput(100, 25) }),
  async run(ctx, input) {
    let q = ctx.supabase.from("companies").select("*", { count: "exact" }).eq("workspace_id", ctx.workspaceId);
    const pattern = likePattern(input.query);
    if (pattern) q = q.or(`name.ilike.${pattern},domain.ilike.${pattern},industry.ilike.${pattern}`);
    const res = await q.order("name").limit(input.limit);
    const rows = (throwOnError(res, "companies") ?? []) as Company[];
    const total = res.count ?? rows.length;
    return {
      summary: `Found ${plural(total, "company", "companies")}`,
      href: "/crm",
      data: {
        total,
        companies: rows.map((c) => ({
          id: c.id,
          name: c.name,
          domain: c.domain,
          industry: c.industry,
          phone: c.phone,
          website: c.website,
          owner: memberName(ctx.members, c.owner_id),
          notes: truncate(c.notes),
          link: companyLink(c.id),
        })),
      },
    };
  },
});

export const searchDeals = defineTool({
  name: "search_deals",
  label: "Searching deals",
  kind: "read",
  feature: "crm",
  description:
    "Find sales pipeline deals. Filter by state (open, won, lost), stage name, company, contact, value and dates. " +
    "Returns matching deals with stage, win probability and value, plus totals: count, total value and probability-weighted value of the matches, " +
    "and the pipeline's stage list. All values are in the workspace currency (USD).",
  input: z.object({
    query: searchText,
    state: z.enum(["open", "won", "lost", "all"]).default("open"),
    stage: z.string().max(60).optional().describe("Exact stage name, e.g. Proposal."),
    company_id: z.uuid().optional(),
    contact_id: z.uuid().optional(),
    min_value: z.number().min(0).optional(),
    closing_before: z.iso.date().optional().describe("Expected close date on or before (YYYY-MM-DD)."),
    closed_after: z.iso.date().optional().describe("Won or lost on or after this date (YYYY-MM-DD)."),
    limit: limitInput(100, 25),
  }),
  async run(ctx, input) {
    const stageList = await listDealStages(ctx);
    const stages = new Map(stageList.map((s) => [s.id, s]));
    let stageIds = stageList
      .filter((s) => input.state === "all" || dealState(s) === input.state)
      .map((s) => s.id);
    if (input.stage) {
      const wanted = input.stage.trim().toLowerCase();
      stageIds = stageIds.filter((id) => stages.get(id)!.name.toLowerCase() === wanted);
      if (!stageIds.length) {
        throw new ToolError(`No ${input.state === "all" ? "" : `${input.state} `}stage named "${input.stage}". Stages: ${stageList.map((s) => s.name).join(", ")}.`);
      }
    }

    let q = ctx.supabase.from("deals").select("*").eq("workspace_id", ctx.workspaceId).in("stage_id", stageIds);
    if (input.company_id) q = q.eq("company_id", input.company_id);
    if (input.contact_id) q = q.eq("contact_id", input.contact_id);
    if (input.min_value !== undefined) q = q.gte("value", input.min_value);
    if (input.closing_before) q = q.lte("expected_close_date", input.closing_before);
    if (input.closed_after) q = q.gte("closed_at", `${input.closed_after}T00:00:00Z`);
    const pattern = likePattern(input.query);
    if (pattern) q = q.or(`title.ilike.${pattern},notes.ilike.${pattern}`);
    // Totals need every match, so fetch up to 2000 and slice for display.
    const res = await q.order("value", { ascending: false }).limit(2000);
    const all = ((throwOnError(res, "deals") ?? []) as Deal[]).map((d) => ({ ...d, value: Number(d.value) }));
    const shown = all.slice(0, input.limit);
    const names = await namesFor(
      ctx,
      shown.map((d) => d.company_id),
      shown.map((d) => d.contact_id),
    );

    const totalValue = all.reduce((s, d) => s + d.value, 0);
    const weighted = all.reduce((s, d) => s + (d.value * (stages.get(d.stage_id)?.probability ?? 0)) / 100, 0);
    return {
      summary: `Found ${plural(all.length, "deal")}`,
      href: "/crm",
      data: {
        totals: { count: all.length, value: totalValue, weighted_value: Math.round(weighted * 100) / 100, currency: "USD" },
        returned: shown.length,
        deals: shown.map((d) => describeDeal(ctx, d, stages, names)),
        pipeline_stages: stageList.map((s) => ({ name: s.name, probability: s.probability, state: dealState(s) })),
      },
    };
  },
});

export const getCrmRecord = defineTool({
  name: "get_crm_record",
  label: "Reading a CRM record",
  kind: "read",
  feature: "crm",
  description:
    "Full detail for one contact or company: fields, related contacts or company, deals, open tasks and the most recent interactions (notes, calls, emails, meetings).",
  input: z.object({ type: z.enum(["contact", "company"]), id: z.uuid() }),
  async run(ctx, { type, id }) {
    const table = type === "contact" ? "contacts" : "companies";
    const rec = throwOnError(
      await ctx.supabase.from(table).select("*").eq("workspace_id", ctx.workspaceId).eq("id", id).maybeSingle(),
      type,
    ) as Contact | Company | null;
    if (!rec) throw new ToolError(`No ${type} with that id in this workspace.`);

    const key = type === "contact" ? "contact_id" : "company_id";
    const [deals, tasks, activities, contacts, stageList] = await Promise.all([
      ctx.supabase.from("deals").select("*").eq("workspace_id", ctx.workspaceId).eq(key, id).limit(50),
      ctx.supabase
        .from("tasks")
        .select("id, title, description, status, priority, due_date, completed_at, assignee_id, project_id, contact_id, company_id, deal_id")
        .eq("workspace_id", ctx.workspaceId)
        .eq(key, id)
        .in("status", ["todo", "in_progress", "in_review"])
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(30),
      ctx.supabase
        .from("activities")
        .select("type, subject, body, occurred_at, contact_id, deal_id")
        .eq("workspace_id", ctx.workspaceId)
        .eq(key, id)
        .order("occurred_at", { ascending: false })
        .limit(15),
      type === "company"
        ? ctx.supabase.from("contacts").select("*").eq("workspace_id", ctx.workspaceId).eq("company_id", id).limit(50)
        : Promise.resolve({ data: [], error: null }),
      listDealStages(ctx),
    ]);
    const stages = new Map(stageList.map((s) => [s.id, s]));
    const dealRows = ((throwOnError(deals, "deals") ?? []) as Deal[]).map((d) => ({ ...d, value: Number(d.value) }));
    const contactRows = (throwOnError(contacts, "contacts") ?? []) as Contact[];
    const companyId = type === "contact" ? (rec as Contact).company_id : id;
    const names = await namesFor(
      ctx,
      [companyId, ...dealRows.map((d) => d.company_id)],
      dealRows.map((d) => d.contact_id),
    );

    const record =
      type === "contact"
        ? describeContact(ctx, rec as Contact, companyId ? (names.company.get(companyId) ?? null) : null)
        : {
            ...(rec as Company),
            owner: memberName(ctx.members, (rec as Company).owner_id),
            notes: truncate((rec as Company).notes, 1000),
            link: companyLink(id),
          };

    return {
      summary: `Read ${type} “${type === "contact" ? fullName((rec as Contact).first_name, (rec as Contact).last_name) : (rec as Company).name}”`,
      href: type === "contact" ? contactLink(id) : companyLink(id),
      data: {
        record,
        contacts: contactRows.map((c) => describeContact(ctx, c, (rec as Company).name)),
        deals: dealRows.map((d) => describeDeal(ctx, d, stages, names)),
        open_tasks: await describeTasks(ctx, (throwOnError(tasks, "tasks") ?? []) as Parameters<typeof describeTasks>[1]),
        recent_interactions: (throwOnError(activities, "activity") ?? []).map((a) => ({ ...a, body: truncate(a.body, 400) })),
      },
    };
  },
});

export const logActivity = defineTool({
  name: "log_activity",
  label: "Logging an interaction",
  kind: "write",
  feature: "crm",
  description:
    "Record a note, call, email or meeting in the interaction history of a contact, company, deal or project. " +
    "Only call this when the user asked to log or note something. At least one of the ids is required.",
  input: z.object({
    type: z.enum(ACTIVITY_TYPE.values).default("note"),
    subject: z.string().trim().min(1).max(200).describe("One-line summary."),
    body: z.string().max(10_000).optional(),
    occurred_at: z.iso.datetime({ offset: true }).optional().describe("When it happened (ISO 8601 with offset). Defaults to now."),
    contact_id: z.uuid().optional(),
    company_id: z.uuid().optional(),
    deal_id: z.uuid().optional(),
    project_id: z.uuid().optional(),
  }),
  async run(_ctx, input) {
    const result = await createActivity({
      type: input.type,
      subject: input.subject,
      body: input.body ?? null,
      occurred_at: input.occurred_at,
      contact_id: input.contact_id ?? null,
      company_id: input.company_id ?? null,
      deal_id: input.deal_id ?? null,
      project_id: input.project_id ?? null,
    });
    if (!result.ok) throw new ToolError(result.error);
    const a = result.data;
    const href = a.contact_id
      ? contactLink(a.contact_id)
      : a.company_id
        ? companyLink(a.company_id)
        : a.project_id
          ? `/projects/${a.project_id}`
          : "/crm";
    return {
      summary: `Logged ${ACTIVITY_TYPE.get(a.type).label.toLowerCase()} “${a.subject}”`,
      href,
      data: { logged: { id: a.id, type: a.type, subject: a.subject, occurred_at: a.occurred_at, link: href } },
    };
  },
});

export const crmTools = [searchContacts, searchCompanies, searchDeals, getCrmRecord, logActivity];
