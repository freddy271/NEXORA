-- =============================================================================
-- Explicit table privileges for the foundation and billing tables.
--
-- Newer Supabase projects no longer grant table privileges to the API roles
-- automatically when a table is created in the public schema. Without these
-- grants every query fails with "permission denied for table ..." before RLS
-- is even evaluated. Row-level security remains the protection: these grants
-- only let the policies run.
--
-- Rule for every new table: grant exactly what the policies allow to
-- `authenticated`, grant all to `service_role` (server-side jobs and
-- webhooks), and grant nothing to `anon`.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- profiles: read via RLS; users edit only their own display fields.
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- workspaces: created only through public.create_workspace(); owners/admins rename;
-- owners delete.
grant select, delete on public.workspaces to authenticated;
grant update (name) on public.workspaces to authenticated;

-- workspace_members: owners/admins manage membership; anyone may leave.
grant select, insert, delete on public.workspace_members to authenticated;
grant update (role) on public.workspace_members to authenticated;

-- workspace_subscriptions: members read; only the service role writes.
grant select on public.workspace_subscriptions to authenticated;

-- Trusted server code (service role bypasses RLS but still needs privileges).
grant all on public.profiles, public.workspaces, public.workspace_members, public.workspace_subscriptions
  to service_role;

-- Signed-out visitors get nothing.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.workspace_subscriptions
  from anon;
