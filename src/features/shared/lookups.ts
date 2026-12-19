import "server-only";

import type { ModuleContext } from "./context";
import type { Lookups, Member } from "./types";

/**
 * Fetch the small reference lists that forms across modules need
 * (project, company, contact, deal and member pickers).
 */
export async function getLookups(ctx: ModuleContext): Promise<Lookups> {
  const { supabase, workspaceId } = ctx;
  const [projects, companies, contacts, deals, members] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, color, status")
      .eq("workspace_id", workspaceId)
      .order("name")
      .limit(500),
    supabase.from("companies").select("id, name").eq("workspace_id", workspaceId).order("name").limit(1000),
    supabase
      .from("contacts")
      .select("id, first_name, last_name, company_id")
      .eq("workspace_id", workspaceId)
      .order("first_name")
      .limit(1000),
    supabase.from("deals").select("id, title").eq("workspace_id", workspaceId).order("title").limit(500),
    getMembers(ctx),
  ]);

  return {
    projects: (projects.data ?? []) as Lookups["projects"],
    companies: companies.data ?? [],
    contacts: contacts.data ?? [],
    deals: deals.data ?? [],
    members,
  };
}

export async function getMembers({ supabase, workspaceId }: ModuleContext): Promise<Member[]> {
  const { data: rows } = await supabase
    .from("workspace_members")
    .select("user_id, role")
    .eq("workspace_id", workspaceId);
  if (!rows?.length) return [];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in(
      "id",
      rows.map((r) => r.user_id),
    );
  const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  return rows.map((r) => ({
    user_id: r.user_id as string,
    role: r.role as string,
    full_name: (byId.get(r.user_id)?.full_name as string | null) ?? null,
    avatar_url: (byId.get(r.user_id)?.avatar_url as string | null) ?? null,
  }));
}
