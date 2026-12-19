-- =============================================================================
-- Core business modules: CRM (companies, contacts, deal stages, deals,
-- activities), Projects, Tasks and per-user dashboard layouts.
--
-- Depends on 20261219000000_foundation.sql and 20261219100000_billing.sql
-- (public.workspace_plan). From the foundation:
--   public.workspaces, public.workspace_members, public.profiles,
--   public.is_workspace_member(uuid), public.has_workspace_role(uuid, text[])
--
-- Design notes
-- * Every business row carries workspace_id. RLS scopes all access to members.
-- * Cross-module links use composite foreign keys (id, workspace_id) so a row
--   can never reference a record that belongs to another workspace, even if a
--   client forges an id. Deleting a parent nulls only the link column.
-- * Viewers read; owners, admins and members write.
-- * Companies are the shared "client" entity: projects, deals and (later)
--   invoices and estimates point at them.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.can_write_workspace(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_workspace_role(ws, array['owner', 'admin', 'member']);
$$;

-- ---------------------------------------------------------------------------
-- CRM: companies
-- ---------------------------------------------------------------------------
create table public.companies (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 200),
  domain       text check (char_length(domain) <= 255),
  industry     text check (char_length(industry) <= 120),
  phone        text check (char_length(phone) <= 50),
  website      text check (char_length(website) <= 500),
  address      text check (char_length(address) <= 1000),
  notes        text check (char_length(notes) <= 10000),
  owner_id     uuid references auth.users (id) on delete set null,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id)
);
create index companies_workspace_name_idx on public.companies (workspace_id, lower(name));

-- ---------------------------------------------------------------------------
-- CRM: contacts (people; leads are contacts with lifecycle_stage = 'lead')
-- ---------------------------------------------------------------------------
create table public.contacts (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  company_id      uuid,
  first_name      text not null check (char_length(btrim(first_name)) between 1 and 100),
  last_name       text check (char_length(last_name) <= 100),
  email           text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone           text check (char_length(phone) <= 50),
  job_title       text check (char_length(job_title) <= 120),
  lifecycle_stage text not null default 'lead'
                  check (lifecycle_stage in ('lead', 'prospect', 'customer', 'churned')),
  source          text check (char_length(source) <= 120),
  notes           text check (char_length(notes) <= 10000),
  owner_id        uuid references auth.users (id) on delete set null,
  created_by      uuid references auth.users (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id)
);
create index contacts_workspace_idx on public.contacts (workspace_id, lifecycle_stage);
create index contacts_company_idx on public.contacts (company_id);
create index contacts_workspace_email_idx on public.contacts (workspace_id, lower(email));

-- ---------------------------------------------------------------------------
-- CRM: deal stages (the sales pipeline, configurable per workspace)
-- ---------------------------------------------------------------------------
create table public.deal_stages (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  position     integer not null default 0,
  probability  smallint not null default 0 check (probability between 0 and 100),
  is_won       boolean not null default false,
  is_lost      boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (id, workspace_id),
  check (not (is_won and is_lost))
);
create index deal_stages_workspace_idx on public.deal_stages (workspace_id, position);

-- ---------------------------------------------------------------------------
-- CRM: deals
-- ---------------------------------------------------------------------------
create table public.deals (
  id                  uuid primary key default gen_random_uuid(),
  workspace_id        uuid not null references public.workspaces (id) on delete cascade,
  stage_id            uuid not null,
  company_id          uuid,
  contact_id          uuid,
  title               text not null check (char_length(btrim(title)) between 1 and 200),
  value               numeric(14, 2) not null default 0 check (value >= 0),
  currency            char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  expected_close_date date,
  closed_at           timestamptz,
  position            double precision not null default 0,
  notes               text check (char_length(notes) <= 10000),
  owner_id            uuid references auth.users (id) on delete set null,
  created_by          uuid references auth.users (id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (stage_id, workspace_id)
    references public.deal_stages (id, workspace_id) on delete restrict,
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id),
  foreign key (contact_id, workspace_id)
    references public.contacts (id, workspace_id) on delete set null (contact_id)
);
create index deals_workspace_stage_idx on public.deals (workspace_id, stage_id, position);
create index deals_company_idx on public.deals (company_id);
create index deals_contact_idx on public.deals (contact_id);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  company_id   uuid,  -- client
  name         text not null check (char_length(btrim(name)) between 1 and 200),
  description  text check (char_length(description) <= 10000),
  status       text not null default 'planning'
               check (status in ('planning', 'active', 'on_hold', 'completed', 'cancelled')),
  priority     text not null default 'medium'
               check (priority in ('low', 'medium', 'high', 'urgent')),
  color        text not null default 'indigo' check (char_length(color) <= 20),
  start_date   date,
  due_date     date,
  budget       numeric(14, 2) check (budget is null or budget >= 0),
  owner_id     uuid references auth.users (id) on delete set null,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  check (due_date is null or start_date is null or due_date >= start_date),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id)
);
create index projects_workspace_status_idx on public.projects (workspace_id, status);
create index projects_company_idx on public.projects (company_id);

-- ---------------------------------------------------------------------------
-- Tasks (optionally linked to a project, contact, company and/or deal)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id   uuid,
  contact_id   uuid,
  company_id   uuid,
  deal_id      uuid,
  title        text not null check (char_length(btrim(title)) between 1 and 300),
  description  text check (char_length(description) <= 10000),
  status       text not null default 'todo'
               check (status in ('todo', 'in_progress', 'in_review', 'done', 'cancelled')),
  priority     text not null default 'medium'
               check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date     date,
  reminder_at  timestamptz,
  completed_at timestamptz,
  position     double precision not null default 0,
  assignee_id  uuid references auth.users (id) on delete set null,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (project_id, workspace_id)
    references public.projects (id, workspace_id) on delete set null (project_id),
  foreign key (contact_id, workspace_id)
    references public.contacts (id, workspace_id) on delete set null (contact_id),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id),
  foreign key (deal_id, workspace_id)
    references public.deals (id, workspace_id) on delete set null (deal_id)
);
create index tasks_workspace_status_idx on public.tasks (workspace_id, status, position);
create index tasks_workspace_due_idx on public.tasks (workspace_id, due_date) where status not in ('done', 'cancelled');
create index tasks_project_idx on public.tasks (project_id);
create index tasks_contact_idx on public.tasks (contact_id);
create index tasks_company_idx on public.tasks (company_id);
create index tasks_deal_idx on public.tasks (deal_id);
create index tasks_assignee_idx on public.tasks (assignee_id);

-- Keep completed_at in sync with status.
create or replace function public.tasks_sync_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = coalesce(new.completed_at, now());
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- CRM: activities (interaction history: notes, calls, emails, meetings)
-- ---------------------------------------------------------------------------
create table public.activities (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  type         text not null check (type in ('note', 'call', 'email', 'meeting')),
  subject      text not null check (char_length(btrim(subject)) between 1 and 200),
  body         text check (char_length(body) <= 10000),
  occurred_at  timestamptz not null default now(),
  contact_id   uuid,
  company_id   uuid,
  deal_id      uuid,
  project_id   uuid,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Must be linked to something when created; links are nulled (not the row
  -- deleted) when a linked record goes away, so shared history survives.
  foreign key (contact_id, workspace_id)
    references public.contacts (id, workspace_id) on delete set null (contact_id),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id),
  foreign key (deal_id, workspace_id)
    references public.deals (id, workspace_id) on delete set null (deal_id),
  foreign key (project_id, workspace_id)
    references public.projects (id, workspace_id) on delete set null (project_id)
);
create index activities_workspace_idx on public.activities (workspace_id, occurred_at desc);
create index activities_contact_idx on public.activities (contact_id);
create index activities_company_idx on public.activities (company_id);
create index activities_deal_idx on public.activities (deal_id);
create index activities_project_idx on public.activities (project_id);

create or replace function public.activities_require_link()
returns trigger
language plpgsql
as $$
begin
  if num_nonnulls(new.contact_id, new.company_id, new.deal_id, new.project_id) = 0 then
    raise exception 'An activity must be linked to a contact, company, deal or project'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger activities_require_link before insert on public.activities
  for each row execute function public.activities_require_link();

-- Task counts per project (drives project progress). Runs with the caller's
-- permissions, so RLS on tasks applies.
create view public.project_task_counts
with (security_invoker = true) as
select
  project_id,
  workspace_id,
  count(*) filter (where status <> 'cancelled')::int as total,
  count(*) filter (where status = 'done')::int      as done
from public.tasks
where project_id is not null
group by project_id, workspace_id;

-- ---------------------------------------------------------------------------
-- Dashboard layouts (one per user per workspace)
-- widgets: [{ "id": "<uuid>", "type": "<widget type>", "size": "sm|md|lg" }]
-- ---------------------------------------------------------------------------
create table public.dashboard_layouts (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  widgets      jsonb not null default '[]'::jsonb
               check (jsonb_typeof(widgets) = 'array' and jsonb_array_length(widgets) <= 40),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (workspace_id, user_id)
);

-- ---------------------------------------------------------------------------
-- updated_at + task triggers
-- ---------------------------------------------------------------------------
create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();
create trigger contacts_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();
create trigger deals_updated_at before update on public.deals
  for each row execute function public.set_updated_at();
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
create trigger tasks_completed_at before insert or update of status on public.tasks
  for each row execute function public.tasks_sync_completed_at();
create trigger activities_updated_at before update on public.activities
  for each row execute function public.set_updated_at();
create trigger dashboard_layouts_updated_at before update on public.dashboard_layouts
  for each row execute function public.set_updated_at();

-- Deals: stamp closed_at when moved into a won/lost stage, clear it otherwise.
create or replace function public.deals_sync_closed_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  closing boolean;
begin
  select (is_won or is_lost) into closing
  from public.deal_stages where id = new.stage_id;

  if coalesce(closing, false) then
    if tg_op = 'INSERT' or old.stage_id is distinct from new.stage_id then
      new.closed_at = coalesce(new.closed_at, now());
    end if;
  else
    new.closed_at = null;
  end if;
  return new;
end;
$$;
create trigger deals_closed_at before insert or update of stage_id on public.deals
  for each row execute function public.deals_sync_closed_at();

-- ---------------------------------------------------------------------------
-- Default pipeline for every workspace (new and existing)
-- ---------------------------------------------------------------------------
create or replace function public.seed_default_deal_stages(ws uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.deal_stages (workspace_id, name, position, probability, is_won, is_lost)
  select ws, s.name, s.position, s.probability, s.is_won, s.is_lost
  from (values
    ('Qualified',   0, 10,  false, false),
    ('Contacted',   1, 25,  false, false),
    ('Proposal',    2, 50,  false, false),
    ('Negotiation', 3, 75,  false, false),
    ('Won',         4, 100, true,  false),
    ('Lost',        5, 0,   false, true)
  ) as s(name, position, probability, is_won, is_lost)
  where not exists (select 1 from public.deal_stages where workspace_id = ws);
$$;
revoke execute on function public.seed_default_deal_stages(uuid) from public, anon, authenticated;

create or replace function public.workspaces_seed_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_default_deal_stages(new.id);
  return new;
end;
$$;
create trigger workspaces_seed_defaults after insert on public.workspaces
  for each row execute function public.workspaces_seed_defaults();

select public.seed_default_deal_stages(id) from public.workspaces;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.companies         enable row level security;
alter table public.contacts          enable row level security;
alter table public.deal_stages       enable row level security;
alter table public.deals             enable row level security;
alter table public.projects          enable row level security;
alter table public.tasks             enable row level security;
alter table public.activities        enable row level security;
alter table public.dashboard_layouts enable row level security;

-- Projects and tasks: every plan.
do $$
declare
  t text;
begin
  foreach t in array array['projects', 'tasks']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.can_write_workspace(workspace_id))', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.can_write_workspace(workspace_id))
         with check (public.can_write_workspace(workspace_id))', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.can_write_workspace(workspace_id))', t);
  end loop;
end;
$$;

-- CRM records: creating and editing needs a paid plan (feature "crm" in
-- src/lib/billing/plans.ts). After a downgrade the data stays readable and
-- deletable, so nothing is held hostage.
do $$
declare
  t text;
begin
  foreach t in array array['companies', 'contacts', 'deals']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.can_write_workspace(workspace_id))
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.can_write_workspace(workspace_id))', t);
  end loop;
end;
$$;

-- Activities: notes on projects are available on every plan; interactions
-- logged against CRM records need a paid plan.
create policy "activities_select" on public.activities for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "activities_insert" on public.activities for insert to authenticated
  with check (
    public.can_write_workspace(workspace_id)
    and (
      public.workspace_plan(workspace_id) <> 'free'
      or (contact_id is null and company_id is null and deal_id is null)
    )
  );
create policy "activities_update" on public.activities for update to authenticated
  using (public.can_write_workspace(workspace_id))
  with check (public.can_write_workspace(workspace_id));
create policy "activities_delete" on public.activities for delete to authenticated
  using (public.can_write_workspace(workspace_id));

-- Plan limit on projects (Free: 3), mirroring PLANS.free.limits.projects in
-- src/lib/billing/plans.ts. Keep the two in sync. Server actions check the
-- same limit first to show a friendly upgrade message.
create or replace function public.enforce_project_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  max_projects integer;
  current_count integer;
begin
  -- Rows the caller may not write are rejected by RLS right after this
  -- trigger; skip them here so the count is never revealed to outsiders.
  -- (Service-role writes have no auth.uid() and are not limited.)
  if not public.can_write_workspace(new.workspace_id) then
    return new;
  end if;
  max_projects := case public.workspace_plan(new.workspace_id) when 'free' then 3 else null end;
  if max_projects is null then
    return new;
  end if;
  -- Serialize concurrent inserts for the same workspace.
  perform pg_advisory_xact_lock(hashtext('project_limit:' || new.workspace_id::text));
  select count(*) into current_count from public.projects where workspace_id = new.workspace_id;
  if current_count >= max_projects then
    raise exception 'Project limit reached for this plan (% projects)', max_projects
      using errcode = 'P0001', hint = 'plan_limit';
  end if;
  return new;
end;
$$;
create trigger projects_enforce_limit before insert on public.projects
  for each row execute function public.enforce_project_limit();

-- Pipeline configuration is an admin concern.
create policy "deal_stages_select" on public.deal_stages for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "deal_stages_insert" on public.deal_stages for insert to authenticated
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));
create policy "deal_stages_update" on public.deal_stages for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (public.has_workspace_role(workspace_id, array['owner', 'admin']));
create policy "deal_stages_delete" on public.deal_stages for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- Dashboard layouts are private to their owner (viewers may customize too).
create policy "dashboard_layouts_select" on public.dashboard_layouts for select to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "dashboard_layouts_insert" on public.dashboard_layouts for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "dashboard_layouts_update" on public.dashboard_layouts for update to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id))
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "dashboard_layouts_delete" on public.dashboard_layouts for delete to authenticated
  using (user_id = auth.uid());

grant select, insert, update, delete on
  public.companies, public.contacts, public.deal_stages, public.deals,
  public.projects, public.tasks, public.activities, public.dashboard_layouts
  to authenticated;
grant select on public.project_task_counts to authenticated;

-- Explicit privileges: don't rely on default privileges (some projects don't
-- auto-grant on new public tables). Server jobs use the service role; anon
-- gets nothing.
grant all on
  public.companies, public.contacts, public.deal_stages, public.deals,
  public.projects, public.tasks, public.activities, public.dashboard_layouts,
  public.project_task_counts
  to service_role;
revoke all on
  public.companies, public.contacts, public.deal_stages, public.deals,
  public.projects, public.tasks, public.activities, public.dashboard_layouts,
  public.project_task_counts
  from anon;
