-- =============================================================================
-- Nexora foundation: profiles, workspaces, workspace members and roles.
--
-- Tenancy model
--   * Every piece of business data belongs to exactly one workspace.
--   * A user can belong to many workspaces through public.workspace_members.
--   * Roles, from most to least privileged: owner, admin, member, viewer.
--   * Row-level security is enabled on every table. Module tables added later
--     should scope their policies with public.is_workspace_member() and
--     public.has_workspace_role().
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profiles: one row per auth user, public-facing details only.
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) between 1 and 120),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Public profile for each auth user.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile automatically when a user signs up (email or OAuth).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(trim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    left(v_name, 120),
    left(nullif(new.raw_user_meta_data ->> 'avatar_url', ''), 2048)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Workspaces (tenants)
-- -----------------------------------------------------------------------------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 64),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is 'A tenant. All business data is scoped to a workspace.';

create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Workspace members and roles
-- -----------------------------------------------------------------------------

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

comment on table public.workspace_members is 'Membership of users in workspaces, with their role.';

create index workspace_members_user_id_idx on public.workspace_members (user_id);

-- -----------------------------------------------------------------------------
-- Authorization helpers used by RLS policies across every module.
-- SECURITY DEFINER so they can read workspace_members without recursing
-- into that table's own policies.
-- -----------------------------------------------------------------------------

create or replace function public.is_workspace_member(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(ws uuid, roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and m.role = any (roles)
  );
$$;

-- True when the current user shares at least one workspace with the given user.
create or replace function public.shares_workspace_with(other_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = other_user
  );
$$;

-- -----------------------------------------------------------------------------
-- Guard rails on membership changes
-- -----------------------------------------------------------------------------

-- Only owners may grant, change or remove the owner role, and a workspace must
-- always keep at least one owner. Runs for every write, so it also protects
-- service-role code paths.
create or replace function public.enforce_workspace_member_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ws uuid := coalesce(new.workspace_id, old.workspace_id);
  v_uid uuid := (select auth.uid());
  v_remaining_owners int;
begin
  -- Owner-role changes need an owner (skipped for trusted server code with no
  -- user, and for the very first member of a new workspace).
  if v_uid is not null
     and not (
       tg_op = 'INSERT'
       and not exists (select 1 from public.workspace_members m where m.workspace_id = v_ws)
     )
     and (
       (tg_op in ('INSERT', 'UPDATE') and new.role = 'owner')
       or (tg_op in ('UPDATE', 'DELETE') and old.role = 'owner')
     )
     and not public.has_workspace_role(v_ws, array['owner'])
  then
    raise exception 'Only an owner can change owner memberships'
      using errcode = '42501';
  end if;

  -- Never leave a workspace without an owner.
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.workspaces w where w.id = v_ws)
  then
    select count(*) into v_remaining_owners
    from public.workspace_members m
    where m.workspace_id = v_ws
      and m.role = 'owner'
      and m.user_id <> old.user_id;

    if v_remaining_owners = 0 then
      raise exception 'A workspace must keep at least one owner'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger workspace_members_enforce_rules
  before insert or update or delete on public.workspace_members
  for each row execute function public.enforce_workspace_member_rules();

-- -----------------------------------------------------------------------------
-- Workspace creation (atomic: workspace + owner membership)
-- -----------------------------------------------------------------------------

create or replace function public.create_workspace(p_name text)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := trim(coalesce(p_name, ''));
  v_base text;
  v_slug text;
  v_ws public.workspaces;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Workspace name must be between 2 and 80 characters'
      using errcode = '22023';
  end if;

  -- Basic abuse guard: cap workspaces created per user.
  if (select count(*) from public.workspaces w where w.created_by = v_uid) >= 20 then
    raise exception 'Workspace limit reached' using errcode = '54000';
  end if;

  v_base := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
  v_base := left(v_base, 48);
  v_base := trim(both '-' from v_base);
  if char_length(v_base) < 2 then
    v_base := 'workspace';
  end if;

  v_slug := v_base;
  while exists (select 1 from public.workspaces w where w.slug = v_slug) loop
    v_slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
  end loop;

  insert into public.workspaces (name, slug, created_by)
  values (v_name, v_slug, v_uid)
  returning * into v_ws;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws.id, v_uid, 'owner');

  return v_ws;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row-level security
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

-- profiles
create policy "Profiles are visible to self and workspace teammates"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or public.shares_workspace_with(id));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- workspaces (inserts go through public.create_workspace only)
create policy "Members can view their workspaces"
  on public.workspaces for select
  to authenticated
  using (public.is_workspace_member(id));

create policy "Owners and admins can update their workspace"
  on public.workspaces for update
  to authenticated
  using (public.has_workspace_role(id, array['owner', 'admin']))
  with check (public.has_workspace_role(id, array['owner', 'admin']));

create policy "Owners can delete their workspace"
  on public.workspaces for delete
  to authenticated
  using (public.has_workspace_role(id, array['owner']));

-- workspace_members
create policy "Members can view fellow members"
  on public.workspace_members for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "Owners and admins can add members"
  on public.workspace_members for insert
  to authenticated
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy "Owners and admins can change member roles"
  on public.workspace_members for update
  to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy "Owners and admins can remove members, anyone can leave"
  on public.workspace_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner', 'admin'])
  );

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------

-- Signed-out visitors get nothing.
revoke all on public.profiles, public.workspaces, public.workspace_members from anon;

-- Columns users may not change directly.
revoke update on public.workspaces from authenticated;
grant update (name) on public.workspaces to authenticated;
revoke insert on public.workspaces from authenticated;

revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

revoke update on public.workspace_members from authenticated;
grant update (role) on public.workspace_members to authenticated;

-- Functions: callable by signed-in users only.
revoke execute on function
  public.create_workspace(text),
  public.is_workspace_member(uuid),
  public.has_workspace_role(uuid, text[]),
  public.shares_workspace_with(uuid),
  public.handle_new_user(),
  public.enforce_workspace_member_rules(),
  public.set_updated_at()
from public, anon;

grant execute on function
  public.create_workspace(text),
  public.is_workspace_member(uuid),
  public.has_workspace_role(uuid, text[]),
  public.shares_workspace_with(uuid)
to authenticated;
