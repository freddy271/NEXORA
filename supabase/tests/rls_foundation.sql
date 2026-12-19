-- RLS smoke test for the foundation migration.
-- Run against a database with the migration applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_foundation.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@test.local', '{"full_name":"Alice"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@test.local',   '{"name":"Bob"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carol@test.local', '{}');

do $$ begin
  assert (select count(*) from public.profiles) = 3, 'profiles created by trigger';
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'Bob', 'name fallback';
end $$;

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon, service_role;

-- Alice creates a workspace
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
insert into t_ids select 'ws_a', id from public.create_workspace('Acme Studio');
insert into t_ids select 'ws_a2', id from public.create_workspace('Acme Studio');

do $$ declare s1 text; s2 text; begin
  select slug into s1 from public.workspaces where id = (select v from t_ids where k='ws_a');
  select slug into s2 from public.workspaces where id = (select v from t_ids where k='ws_a2');
  assert s1 = 'acme-studio', 'slug generated: ' || s1;
  assert s2 like 'acme-studio-%', 'unique slug: ' || s2;
  assert (select role from public.workspace_members where workspace_id = (select v from t_ids where k='ws_a')) = 'owner';
end $$;

-- Alice adds Bob as member (allowed: owner)
insert into public.workspace_members (workspace_id, user_id, role)
values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-00000000000b', 'member');

-- Alice can't create a workspace row directly
do $$ begin
  begin
    insert into public.workspaces (name, slug) values ('Hack', 'hack');
    raise exception 'direct insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Alice cannot demote herself (last owner)
do $$ begin
  begin
    update public.workspace_members set role = 'admin'
    where workspace_id = (select v from t_ids where k='ws_a') and user_id = '00000000-0000-0000-0000-00000000000a';
    raise exception 'demoting last owner should fail';
  exception when check_violation then null; end;
end $$;

-- Bob: sees ws_a only, sees Alice's profile, cannot see Carol
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  assert (select count(*) from public.workspaces) = 1, 'bob sees one workspace';
  assert (select count(*) from public.workspace_members) = 2, 'bob sees 2 members';
  assert (select count(*) from public.profiles) = 2, 'bob sees self + alice';
end $$;

-- Bob (member) cannot rename, cannot add members, cannot promote himself
do $$ declare n int; begin
  update public.workspaces set name = 'Bobco' where id = (select v from t_ids where k='ws_a');
  get diagnostics n = row_count; assert n = 0, 'member cannot rename';
  update public.workspace_members set role = 'owner' where user_id = '00000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count; assert n = 0, 'member cannot self-promote';
  begin
    insert into public.workspace_members (workspace_id, user_id, role)
    values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-00000000000c', 'member');
    raise exception 'member should not add members';
  exception when insufficient_privilege then null; end;
end $$;

-- Carol: sees nothing
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
do $$ begin
  assert (select count(*) from public.workspaces) = 0, 'carol sees no workspaces';
  assert (select count(*) from public.workspace_members) = 0, 'carol sees no members';
  assert (select count(*) from public.profiles) = 1, 'carol sees only self';
  assert not public.is_workspace_member((select v from t_ids where k='ws_a')), 'carol not member';
end $$;

-- Alice promotes Bob to admin; admin cannot grant owner
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
update public.workspace_members set role = 'admin'
where workspace_id = (select v from t_ids where k='ws_a') and user_id = '00000000-0000-0000-0000-00000000000b';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
do $$ begin
  begin
    insert into public.workspace_members (workspace_id, user_id, role)
    values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-00000000000c', 'owner');
    raise exception 'admin should not grant owner';
  exception when insufficient_privilege then null; end;
  update public.workspaces set name = 'Acme Renamed' where id = (select v from t_ids where k='ws_a');
  assert (select name from public.workspaces where id = (select v from t_ids where k='ws_a')) = 'Acme Renamed', 'admin can rename';
  begin
    update public.workspaces set slug = 'x' where id = (select v from t_ids where k='ws_a');
    raise exception 'slug should be immutable for users';
  exception when insufficient_privilege then null; end;
end $$;

-- Owner deletes workspace (cascade must not trip the last-owner rule)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
delete from public.workspaces where id = (select v from t_ids where k='ws_a2');
do $$ begin
  assert (select count(*) from public.workspaces) = 1, 'workspace deleted';
end $$;

-- Billing table (if present): members read, nobody but the service role writes
reset role;
do $$ begin
  if to_regclass('public.workspace_subscriptions') is not null then
    set local role service_role;
    insert into public.workspace_subscriptions (workspace_id, plan)
    values ((select v from t_ids where k='ws_a'), 'pro');
    reset role;
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
    assert (select plan from public.workspace_subscriptions) = 'pro', 'member reads subscription';
    begin
      update public.workspace_subscriptions set plan = 'enterprise';
      raise exception 'member must not write subscription';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);
    assert (select count(*) from public.workspace_subscriptions) = 0, 'outsider sees no subscription';
    reset role;
  end if;
end $$;

-- anon sees nothing
reset role;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.workspaces;
    raise exception 'anon should have no access';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select 'ALL RLS TESTS PASSED' as result;
rollback;
