-- =============================================================================
-- Workspace invitations
--
-- Owners and admins invite someone by email. The invitee gets a link with a
-- one-time token and accepts it while signed in with that same (confirmed)
-- email. Only a SHA-256 hash of the token is stored, never the token itself.
--
-- Client API (all RPCs, signed-in users only):
--   create_workspace_invitation(workspace_id, email, role) -> invitation_id, token, token_expires_at
--   revoke_workspace_invitation(invitation_id)
--   get_workspace_invitation(token)    -> preview for the invite landing page
--   accept_workspace_invitation(token) -> workspace_id
-- Owners and admins can also read their workspace's invitations directly.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Table
-- -----------------------------------------------------------------------------
create table public.workspace_invitations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email        text not null
               check (
                 email = lower(trim(email))
                 and char_length(email) <= 320
                 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
               ),
  role         text not null default 'member'
               check (role = any (array['admin', 'member', 'viewer'])),
  token_hash   bytea not null unique,
  invited_by   uuid default auth.uid() references auth.users (id) on delete set null,
  expires_at   timestamptz not null default (now() + interval '7 days'),
  accepted_at  timestamptz,
  accepted_by  uuid references auth.users (id) on delete set null,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint workspace_invitations_single_outcome
    check (accepted_at is null or revoked_at is null)
);

comment on table public.workspace_invitations is
  'Email invitations to join a workspace. Writes go through the invitation functions only.';

-- One open invitation per email per workspace (re-inviting rotates the token).
create unique index workspace_invitations_one_open_per_email
  on public.workspace_invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;

create index workspace_invitations_invited_by_idx  on public.workspace_invitations (invited_by);
create index workspace_invitations_accepted_by_idx on public.workspace_invitations (accepted_by);

create trigger workspace_invitations_set_updated_at
  before update on public.workspace_invitations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Access: read-only for owners/admins of the workspace, and never the hash.
-- No insert/update/delete grants: all writes go through the functions below.
-- -----------------------------------------------------------------------------
alter table public.workspace_invitations enable row level security;

revoke all on public.workspace_invitations from anon, authenticated;
grant select (id, workspace_id, email, role, invited_by, expires_at,
              accepted_at, accepted_by, revoked_at, created_at, updated_at)
  on public.workspace_invitations to authenticated;

create policy "Owners and admins can view their workspace invitations"
  on public.workspace_invitations
  for select to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- -----------------------------------------------------------------------------
-- create_workspace_invitation
-- Returns the raw token once. Send it in the invite link; it is not stored.
-- Calling it again for the same open invite issues a new token and expiry
-- (the old link stops working), so it doubles as "resend".
-- -----------------------------------------------------------------------------
create or replace function public.create_workspace_invitation(
  p_workspace_id uuid,
  p_email        text,
  p_role         text default 'member'
)
returns table (invitation_id uuid, token text, token_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role  text := coalesce(p_role, 'member');
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash  bytea := extensions.digest(v_token, 'sha256');
  v_inv   public.workspace_invitations;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if not public.has_workspace_role(p_workspace_id, array['owner', 'admin']) then
    raise exception 'Only owners and admins can invite people' using errcode = '42501';
  end if;

  if v_role not in ('admin', 'member', 'viewer') then
    raise exception 'Role must be admin, member or viewer' using errcode = '22023';
  end if;

  -- DECISION: admins can invite members and viewers; only owners can invite admins.
  if v_role = 'admin' and not public.has_workspace_role(p_workspace_id, array['owner']) then
    raise exception 'Only owners can invite admins' using errcode = '42501';
  end if;

  if char_length(v_email) > 320
     or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.workspace_members m
    join auth.users u on u.id = m.user_id
    where m.workspace_id = p_workspace_id
      and lower(u.email) = v_email
  ) then
    raise exception 'That person is already a member of this workspace' using errcode = '23505';
  end if;

  -- Abuse guard. DECISION: cap on open invitations per workspace.
  if (
    select count(*)
    from public.workspace_invitations i
    where i.workspace_id = p_workspace_id
      and i.accepted_at is null
      and i.revoked_at is null
      and i.expires_at > now()
  ) >= 50 then
    raise exception 'Too many open invitations for this workspace' using errcode = '54000';
  end if;

  -- Re-invite: rotate the token on the existing open invitation.
  update public.workspace_invitations i
     set token_hash = v_hash,
         role       = v_role,
         invited_by = v_uid,
         expires_at = now() + interval '7 days'
   where i.workspace_id = p_workspace_id
     and i.email = v_email
     and i.accepted_at is null
     and i.revoked_at is null
  returning * into v_inv;

  if not found then
    insert into public.workspace_invitations (workspace_id, email, role, token_hash, invited_by)
    values (p_workspace_id, v_email, v_role, v_hash, v_uid)
    returning * into v_inv;
  end if;

  return query select v_inv.id, v_token, v_inv.expires_at;
end;
$$;

-- -----------------------------------------------------------------------------
-- revoke_workspace_invitation (owners and admins)
-- -----------------------------------------------------------------------------
create or replace function public.revoke_workspace_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  update public.workspace_invitations i
     set revoked_at = now()
   where i.id = p_invitation_id
     and i.accepted_at is null
     and i.revoked_at is null
     and public.has_workspace_role(i.workspace_id, array['owner', 'admin']);

  if not found then
    raise exception 'Invitation not found or already closed' using errcode = 'P0002';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- get_workspace_invitation: what the invite landing page shows.
-- Anyone signed in who holds the token can see it; the token is the secret.
-- Returns no row if the token is unknown, used, revoked or expired.
-- -----------------------------------------------------------------------------
create or replace function public.get_workspace_invitation(p_token text)
returns table (
  workspace_name   text,
  role             text,
  invited_email    text,
  invited_by_name  text,
  token_expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.name, i.role, i.email, p.full_name, i.expires_at
  from public.workspace_invitations i
  join public.workspaces w on w.id = i.workspace_id
  left join public.profiles p on p.id = i.invited_by
  where (select auth.uid()) is not null
    and p_token ~ '^[0-9a-f]{64}$'
    and i.token_hash = extensions.digest(p_token, 'sha256')
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now();
$$;

-- -----------------------------------------------------------------------------
-- accept_workspace_invitation
-- Checks the token, expiry and that the signed-in user's confirmed email is the
-- invited one, then adds the membership. Safe to call twice by the same user.
-- -----------------------------------------------------------------------------
create or replace function public.accept_workspace_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := (select auth.uid());
  v_inv        public.workspace_invitations;
  v_email      text;
  v_confirmed  timestamptz;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'This invitation link is not valid' using errcode = 'P0002';
  end if;

  select * into v_inv
  from public.workspace_invitations i
  where i.token_hash = extensions.digest(p_token, 'sha256')
  for update;

  if not found or v_inv.revoked_at is not null then
    raise exception 'This invitation link is not valid' using errcode = 'P0002';
  end if;

  if v_inv.accepted_at is not null then
    if v_inv.accepted_by = v_uid then
      return v_inv.workspace_id;  -- already accepted by this user
    end if;
    raise exception 'This invitation has already been used' using errcode = 'P0002';
  end if;

  if v_inv.expires_at <= now() then
    raise exception 'This invitation has expired' using errcode = 'P0002';
  end if;

  select lower(u.email), u.email_confirmed_at
    into v_email, v_confirmed
  from auth.users u
  where u.id = v_uid;

  if v_confirmed is null then
    raise exception 'Please confirm your email address first' using errcode = '42501';
  end if;

  if v_email is distinct from v_inv.email then
    raise exception 'This invitation was sent to a different email address'
      using errcode = '42501';
  end if;

  -- An existing member keeps their current role.
  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_inv.workspace_id, v_uid, v_inv.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invitations i
     set accepted_at = now(),
         accepted_by = v_uid
   where i.id = v_inv.id;

  return v_inv.workspace_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Function permissions: signed-in users only.
-- -----------------------------------------------------------------------------
revoke all on function public.create_workspace_invitation(uuid, text, text) from public, anon;
revoke all on function public.revoke_workspace_invitation(uuid)             from public, anon;
revoke all on function public.get_workspace_invitation(text)                from public, anon;
revoke all on function public.accept_workspace_invitation(text)             from public, anon;

grant execute on function public.create_workspace_invitation(uuid, text, text) to authenticated;
grant execute on function public.revoke_workspace_invitation(uuid)             to authenticated;
grant execute on function public.get_workspace_invitation(text)                to authenticated;
grant execute on function public.accept_workspace_invitation(text)             to authenticated;
