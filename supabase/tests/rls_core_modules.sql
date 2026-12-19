-- RLS and integrity test for 20261219110000_core_modules.sql.
-- Run against a database with all migrations applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_core_modules.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local',  '{"full_name":"Owner A"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'viewer-a@test.local', '{"full_name":"Viewer A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.local',  '{"full_name":"Owner B"}');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon;

set local role authenticated;

-- Workspace B with a project
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
insert into t_ids select 'ws_b', id from public.create_workspace('Beta');
with x as (
  insert into public.projects (workspace_id, name) values ((select v from t_ids where k='ws_b'), 'Secret B') returning id
) insert into t_ids select 'proj_b', id from x;

-- Free plan: no CRM writes, project notes allowed, max 3 projects
do $$ begin
  begin
    insert into public.companies (workspace_id, name) values ((select v from t_ids where k='ws_b'), 'Free Co');
    raise exception 'free plan CRM insert should fail';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.activities (workspace_id, type, subject, project_id)
values ((select v from t_ids where k='ws_b'), 'note', 'Project note on free', (select v from t_ids where k='proj_b'));
insert into public.projects (workspace_id, name) values
  ((select v from t_ids where k='ws_b'), 'B2'), ((select v from t_ids where k='ws_b'), 'B3');
do $$ begin
  begin
    insert into public.projects (workspace_id, name) values ((select v from t_ids where k='ws_b'), 'B4');
    raise exception 'fourth project on free should fail';
  exception when raise_exception then null; end;
end $$;

-- Workspace A
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
insert into t_ids select 'ws_a', id from public.create_workspace('Acme');
insert into public.workspace_members (workspace_id, user_id, role)
values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-0000000000a2', 'viewer');

-- Workspace A is on Pro (subscriptions are written by the service role only)
reset role;
insert into public.workspace_subscriptions (workspace_id, plan, status)
values ((select v from t_ids where k='ws_a'), 'pro', 'active');
set local role authenticated;

do $$ begin
  assert (select count(*) from public.deal_stages where workspace_id = (select v from t_ids where k='ws_a')) = 6,
    'default pipeline seeded for new workspace';
  assert (select count(*) from public.projects) = 0, 'cannot see other workspace projects';
end $$;

-- Cannot write into another workspace
do $$ begin
  begin
    insert into public.projects (workspace_id, name) values ((select v from t_ids where k='ws_b'), 'Intrude');
    raise exception 'cross-workspace insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Cannot link to a record in another workspace, even with its id
do $$ begin
  begin
    insert into public.tasks (workspace_id, title, project_id)
    values ((select v from t_ids where k='ws_a'), 'x', (select v from t_ids where k='proj_b'));
    raise exception 'cross-workspace link should fail';
  exception when foreign_key_violation then null; end;
end $$;

-- Linked records, progress view, completed_at and closed_at triggers
with x as (
  insert into public.companies (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'Northwind') returning id
) insert into t_ids select 'company', id from x;
with x as (
  insert into public.contacts (workspace_id, first_name, company_id)
  values ((select v from t_ids where k='ws_a'), 'Dana', (select v from t_ids where k='company')) returning id
) insert into t_ids select 'contact', id from x;
with x as (
  insert into public.projects (workspace_id, name, company_id)
  values ((select v from t_ids where k='ws_a'), 'Site', (select v from t_ids where k='company')) returning id
) insert into t_ids select 'proj', id from x;
insert into public.tasks (workspace_id, title, project_id, contact_id, status) values
  ((select v from t_ids where k='ws_a'), 'Done task', (select v from t_ids where k='proj'), (select v from t_ids where k='contact'), 'done'),
  ((select v from t_ids where k='ws_a'), 'Open task', (select v from t_ids where k='proj'), null, 'todo');
insert into public.deals (workspace_id, title, value, stage_id, contact_id)
select (select v from t_ids where k='ws_a'), 'Won deal', 1000, id, (select v from t_ids where k='contact')
from public.deal_stages where workspace_id = (select v from t_ids where k='ws_a') and is_won;
insert into public.activities (workspace_id, type, subject, contact_id)
values ((select v from t_ids where k='ws_a'), 'call', 'Intro call', (select v from t_ids where k='contact'));

do $$ begin
  assert (select total from public.project_task_counts where project_id = (select v from t_ids where k='proj')) = 2, 'task total';
  assert (select done from public.project_task_counts where project_id = (select v from t_ids where k='proj')) = 1, 'task done';
  assert (select completed_at is not null from public.tasks where title = 'Done task'), 'completed_at set';
  assert (select closed_at is not null from public.deals where title = 'Won deal'), 'closed_at set';
end $$;

-- Activities must be linked to something
do $$ begin
  begin
    insert into public.activities (workspace_id, type, subject) values ((select v from t_ids where k='ws_a'), 'note', 'orphan');
    raise exception 'unlinked activity should fail';
  exception when check_violation then null; end;
end $$;

-- Owners and admins can configure the pipeline (members cannot; see policies)
insert into public.deal_stages (workspace_id, name, position) values ((select v from t_ids where k='ws_a'), 'Demo', 9);

-- Deleting a contact keeps its tasks, deals and history (links nulled)
delete from public.contacts where id = (select v from t_ids where k='contact');
do $$ begin
  assert (select count(*) from public.tasks where title = 'Done task' and contact_id is null) = 1, 'task kept';
  assert (select count(*) from public.deals where contact_id is null) = 1, 'deal kept';
  assert (select count(*) from public.activities where subject = 'Intro call') = 1, 'activity kept';
end $$;

insert into public.dashboard_layouts (workspace_id, widgets)
values ((select v from t_ids where k='ws_a'), '[{"id":"1","type":"kpis","size":"lg"}]');

-- Viewer: reads data, cannot write, cannot see others' layouts, can keep their own
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
do $$ begin
  assert (select count(*) from public.projects) = 1, 'viewer reads projects';
  assert (select count(*) from public.dashboard_layouts) = 0, 'layouts are private';
  begin
    insert into public.tasks (workspace_id, title) values ((select v from t_ids where k='ws_a'), 'viewer task');
    raise exception 'viewer insert should fail';
  exception when insufficient_privilege then null; end;
  update public.projects set name = 'hacked';
  assert (select count(*) from public.projects where name = 'hacked') = 0, 'viewer update is a no-op';
  delete from public.tasks;
  assert (select count(*) from public.tasks) = 2, 'viewer delete is a no-op';
end $$;
insert into public.dashboard_layouts (workspace_id) values ((select v from t_ids where k='ws_a'));

reset role;
select 'rls_core_modules: all checks passed' as result;
rollback;
