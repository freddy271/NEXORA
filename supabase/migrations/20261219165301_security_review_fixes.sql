alter function public.workspace_plan(uuid) security invoker;

revoke update on public.workspace_members from authenticated;
grant update (role) on public.workspace_members to authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_workspace_member_rules() from public, anon, authenticated;

revoke insert, update, delete, truncate on public.workspace_subscriptions from anon, authenticated;
revoke truncate on public.workspaces, public.workspace_members, public.profiles from anon, authenticated;

create index if not exists workspaces_created_by_idx on public.workspaces (created_by);
