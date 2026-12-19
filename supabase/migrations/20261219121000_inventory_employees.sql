-- =============================================================================
-- Inventory (locations, products, stock levels, stock movements) and
-- Team (departments, employees, time off).
--
-- Depends on 20261219110000_core_modules.sql (companies, set_updated_at,
-- can_write_workspace) and 20261219100000_billing.sql (workspace_plan).
--
-- Design notes
-- * Same tenancy rules as the core modules: every row carries workspace_id,
--   cross-module links use composite foreign keys (id, workspace_id), and
--   deleting a linked record nulls the link instead of deleting rows.
-- * Stock levels (product_stock) are never written by clients. They change
--   only through stock_movements, an append-only ledger; a trigger applies
--   each movement and refuses one that would take stock below zero. To fix a
--   mistake, record an adjustment.
-- * Suppliers are CRM companies (products.supplier_id -> companies).
-- * Employees are HR records. One may be linked to a workspace member
--   (employees.user_id), which ties them to task assignees and owners.
-- * Plan gates mirror src/lib/billing/plans.ts: inventory writes need
--   Business or Enterprise; team (employee) writes need any paid plan. After a
--   downgrade the data stays readable and deletable.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Inventory: locations (warehouses, stores, vans...)
-- ---------------------------------------------------------------------------
create table public.inventory_locations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 100),
  address      text check (char_length(address) <= 1000),
  is_default   boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index inventory_locations_name_idx on public.inventory_locations (workspace_id, lower(btrim(name)));
create unique index inventory_locations_default_idx on public.inventory_locations (workspace_id) where is_default;

-- ---------------------------------------------------------------------------
-- Inventory: products
-- ---------------------------------------------------------------------------
create table public.products (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id) on delete cascade,
  supplier_id      uuid,  -- a CRM company
  sku              text check (char_length(btrim(sku)) between 1 and 64),
  name             text not null check (char_length(btrim(name)) between 1 and 200),
  description      text check (char_length(description) <= 5000),
  category         text check (char_length(category) <= 100),
  unit             text not null default 'pcs' check (char_length(btrim(unit)) between 1 and 20),
  cost_price       numeric(14, 2) not null default 0 check (cost_price >= 0),
  sale_price       numeric(14, 2) check (sale_price is null or sale_price >= 0),
  reorder_point    numeric(14, 3) check (reorder_point is null or reorder_point >= 0),
  reorder_quantity numeric(14, 3) check (reorder_quantity is null or reorder_quantity > 0),
  is_active        boolean not null default true,
  created_by       uuid references auth.users (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (supplier_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (supplier_id)
);
create unique index products_sku_idx on public.products (workspace_id, lower(sku)) where sku is not null;
create index products_workspace_name_idx on public.products (workspace_id, lower(name));
create index products_supplier_idx on public.products (supplier_id);

-- ---------------------------------------------------------------------------
-- Inventory: stock on hand per product and location (maintained by trigger)
-- ---------------------------------------------------------------------------
create table public.product_stock (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  product_id   uuid not null,
  location_id  uuid not null,
  quantity     numeric(14, 3) not null default 0 check (quantity >= 0),
  updated_at   timestamptz not null default now(),
  primary key (product_id, location_id),
  foreign key (product_id, workspace_id)
    references public.products (id, workspace_id) on delete cascade,
  foreign key (location_id, workspace_id)
    references public.inventory_locations (id, workspace_id) on delete cascade
);
create index product_stock_workspace_idx on public.product_stock (workspace_id);
create index product_stock_location_idx on public.product_stock (location_id);

-- ---------------------------------------------------------------------------
-- Inventory: stock movements (append-only ledger)
--   receive  +quantity at location_id (purchases, returns from customers)
--   issue    -quantity at location_id (sales, usage, write-offs)
--   adjust   signed quantity at location_id (stock counts, corrections)
--   transfer -quantity at location_id, +quantity at to_location_id
-- ---------------------------------------------------------------------------
create table public.stock_movements (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id) on delete cascade,
  product_id     uuid not null,
  location_id    uuid not null,
  to_location_id uuid,
  type           text not null check (type in ('receive', 'issue', 'adjust', 'transfer')),
  quantity       numeric(14, 3) not null,
  unit_cost      numeric(14, 2) check (unit_cost is null or unit_cost >= 0),
  reference      text check (char_length(reference) <= 200),
  note           text check (char_length(note) <= 2000),
  occurred_at    timestamptz not null default now(),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  check ((type = 'adjust' and quantity <> 0) or (type <> 'adjust' and quantity > 0)),
  check ((type = 'transfer') = (to_location_id is not null)),
  check (to_location_id is null or to_location_id <> location_id),
  foreign key (product_id, workspace_id)
    references public.products (id, workspace_id) on delete cascade,
  -- Locations with history can't be deleted (keeps the ledger complete).
  foreign key (location_id, workspace_id)
    references public.inventory_locations (id, workspace_id) on delete restrict,
  foreign key (to_location_id, workspace_id)
    references public.inventory_locations (id, workspace_id) on delete restrict
);
create index stock_movements_workspace_idx on public.stock_movements (workspace_id, occurred_at desc);
create index stock_movements_product_idx on public.stock_movements (product_id, occurred_at desc);
create index stock_movements_location_idx on public.stock_movements (location_id);
create index stock_movements_to_location_idx on public.stock_movements (to_location_id);

-- Apply a movement to product_stock. SECURITY DEFINER because clients can't
-- write product_stock; RLS on stock_movements decides who may insert.
create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  delta numeric(14, 3);
  remaining numeric(14, 3);
begin
  -- Rows the caller may not write are rejected by RLS right after this
  -- trigger; skip them so stock levels are never revealed or touched. The
  -- product and locations must belong to the row's workspace (the composite
  -- foreign keys reject the row otherwise).
  if (auth.uid() is not null and not public.can_write_workspace(new.workspace_id))
     or not exists (select 1 from public.products p where p.id = new.product_id and p.workspace_id = new.workspace_id)
     or not exists (select 1 from public.inventory_locations l where l.id = new.location_id and l.workspace_id = new.workspace_id)
     or (new.to_location_id is not null and not exists (
          select 1 from public.inventory_locations l where l.id = new.to_location_id and l.workspace_id = new.workspace_id))
  then
    return new;
  end if;

  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;

  delta := case new.type
    when 'receive' then new.quantity
    when 'adjust' then new.quantity
    else -new.quantity
  end;

  insert into public.product_stock (workspace_id, product_id, location_id, quantity)
  values (new.workspace_id, new.product_id, new.location_id, 0)
  on conflict (product_id, location_id) do nothing;

  -- Lock the row so concurrent movements are applied one at a time.
  select quantity + delta into remaining
    from public.product_stock
   where product_id = new.product_id and location_id = new.location_id
     for update;
  if remaining < 0 then
    raise exception 'Not enough stock at this location (% short)', rtrim(rtrim((-remaining)::text, '0'), '.')
      using errcode = 'P0001', hint = 'insufficient_stock';
  end if;

  update public.product_stock
     set quantity = remaining, updated_at = now()
   where product_id = new.product_id and location_id = new.location_id;

  if new.type = 'transfer' then
    insert into public.product_stock (workspace_id, product_id, location_id, quantity)
    values (new.workspace_id, new.product_id, new.to_location_id, new.quantity)
    on conflict (product_id, location_id)
      do update set quantity = public.product_stock.quantity + excluded.quantity, updated_at = now();
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Team: departments and employees
-- ---------------------------------------------------------------------------
create table public.departments (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 100),
  description  text check (char_length(description) <= 2000),
  manager_id   uuid,  -- an employee; FK added below
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index departments_name_idx on public.departments (workspace_id, lower(btrim(name)));

create table public.employees (
  id                 uuid primary key default gen_random_uuid(),
  workspace_id       uuid not null references public.workspaces (id) on delete cascade,
  user_id            uuid,  -- linked workspace member, if they use Nexora
  department_id      uuid,
  manager_id         uuid,
  first_name         text not null check (char_length(btrim(first_name)) between 1 and 100),
  last_name          text check (char_length(last_name) <= 100),
  email              text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone              text check (char_length(phone) <= 50),
  job_title          text check (char_length(job_title) <= 120),
  employment_type    text not null default 'full_time'
                     check (employment_type in ('full_time', 'part_time', 'contractor', 'intern')),
  status             text not null default 'active' check (status in ('active', 'on_leave', 'former')),
  location           text check (char_length(location) <= 120),
  start_date         date,
  end_date           date,
  time_off_allowance numeric(5, 1) not null default 25 check (time_off_allowance between 0 and 366),
  notes              text check (char_length(notes) <= 10000),
  created_by         uuid references auth.users (id) on delete set null default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, workspace_id),
  unique (workspace_id, user_id),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (manager_id is null or manager_id <> id),
  -- Only members of this workspace can be linked; leaving unlinks them.
  foreign key (workspace_id, user_id)
    references public.workspace_members (workspace_id, user_id) on delete set null (user_id),
  foreign key (department_id, workspace_id)
    references public.departments (id, workspace_id) on delete set null (department_id),
  foreign key (manager_id, workspace_id)
    references public.employees (id, workspace_id) on delete set null (manager_id)
);
create index employees_workspace_idx on public.employees (workspace_id, status);
create index employees_department_idx on public.employees (department_id);
create index employees_manager_idx on public.employees (manager_id);

alter table public.departments
  add foreign key (manager_id, workspace_id)
    references public.employees (id, workspace_id) on delete set null (manager_id);
create index departments_manager_idx on public.departments (manager_id);

-- ---------------------------------------------------------------------------
-- Team: time off
-- ---------------------------------------------------------------------------
create table public.time_off_requests (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  employee_id  uuid not null,
  type         text not null default 'vacation'
               check (type in ('vacation', 'sick', 'personal', 'parental', 'unpaid', 'other')),
  start_date   date not null,
  end_date     date not null,
  days         numeric(5, 1) not null check (days > 0 and days <= 366),
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'declined', 'cancelled')),
  note         text check (char_length(note) <= 2000),
  reviewed_by  uuid references auth.users (id) on delete set null,
  reviewed_at  timestamptz,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date >= start_date),
  foreign key (employee_id, workspace_id)
    references public.employees (id, workspace_id) on delete cascade
);
create index time_off_workspace_idx on public.time_off_requests (workspace_id, start_date);
create index time_off_employee_idx on public.time_off_requests (employee_id, start_date);

-- Who may do what with a request:
-- * owners and admins: anything (approve, decline, edit, record past leave);
-- * members: submit pending requests, and edit or cancel a pending request
--   they submitted or that is their own (employee linked to them).
create or replace function public.time_off_enforce_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  is_admin boolean;
  is_own boolean;
begin
  if uid is null then
    return new;  -- trusted server code
  end if;
  -- Leave rows the caller can't write to RLS (no information leaks).
  if not public.can_write_workspace(new.workspace_id) then
    return new;
  end if;
  is_admin := public.has_workspace_role(new.workspace_id, array['owner', 'admin']);

  if tg_op = 'INSERT' then
    new.created_by := uid;
    if new.status <> 'pending' and not is_admin then
      raise exception 'Only owners and admins can approve or decline time off'
        using errcode = '42501';
    end if;
  else
    new.workspace_id := old.workspace_id;
    new.created_by := old.created_by;
    if not is_admin then
      is_own := old.created_by = uid or exists (
        select 1 from public.employees e where e.id = old.employee_id and e.user_id = uid);
      if not is_own then
        raise exception 'Only owners and admins can change other people''s time off'
          using errcode = '42501';
      end if;
      if old.status <> 'pending' then
        raise exception 'Only pending requests can be changed'
          using errcode = '42501';
      end if;
      if new.status not in ('pending', 'cancelled') then
        raise exception 'Only owners and admins can approve or decline time off'
          using errcode = '42501';
      end if;
      new.employee_id := old.employee_id;
    end if;
  end if;

  if new.status in ('approved', 'declined')
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    new.reviewed_by := uid;
    new.reviewed_at := now();
  elsif new.status = 'pending' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger inventory_locations_updated_at before update on public.inventory_locations
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger stock_movements_apply before insert on public.stock_movements
  for each row execute function public.apply_stock_movement();
create trigger departments_updated_at before update on public.departments
  for each row execute function public.set_updated_at();
create trigger employees_updated_at before update on public.employees
  for each row execute function public.set_updated_at();
create trigger time_off_requests_updated_at before update on public.time_off_requests
  for each row execute function public.set_updated_at();
create trigger time_off_requests_rules before insert or update on public.time_off_requests
  for each row execute function public.time_off_enforce_rules();

-- ---------------------------------------------------------------------------
-- Default stock location for every workspace (new and existing)
-- ---------------------------------------------------------------------------
create or replace function public.seed_default_inventory_location(ws uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.inventory_locations (workspace_id, name, is_default)
  select ws, 'Main location', true
  where not exists (select 1 from public.inventory_locations where workspace_id = ws);
$$;
revoke execute on function public.seed_default_inventory_location(uuid) from public, anon, authenticated;

create or replace function public.workspaces_seed_inventory()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_default_inventory_location(new.id);
  return new;
end;
$$;
create trigger workspaces_seed_inventory after insert on public.workspaces
  for each row execute function public.workspaces_seed_inventory();

select public.seed_default_inventory_location(id) from public.workspaces;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.inventory_locations enable row level security;
alter table public.products            enable row level security;
alter table public.product_stock       enable row level security;
alter table public.stock_movements     enable row level security;
alter table public.departments         enable row level security;
alter table public.employees           enable row level security;
alter table public.time_off_requests   enable row level security;

-- Inventory: feature "inventory" (Business and Enterprise).
do $$
declare
  t text;
begin
  foreach t in array array['inventory_locations', 'products']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) in (''business'', ''enterprise''))', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.can_write_workspace(workspace_id))
         with check (public.can_write_workspace(workspace_id)
                     and public.workspace_plan(workspace_id) in (''business'', ''enterprise''))', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.can_write_workspace(workspace_id))', t);
  end loop;
end;
$$;

create policy "product_stock_select" on public.product_stock for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "stock_movements_select" on public.stock_movements for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "stock_movements_insert" on public.stock_movements for insert to authenticated
  with check (public.can_write_workspace(workspace_id)
              and public.workspace_plan(workspace_id) in ('business', 'enterprise'));

-- Team records: managed by owners and admins on a paid plan, readable by all
-- members. Feature "team" in plans.ts.
do $$
declare
  t text;
begin
  foreach t in array array['departments', 'employees']
  loop
    execute format(
      'create policy "%1$s_select" on public.%1$I for select to authenticated
         using (public.is_workspace_member(workspace_id))', t);
    execute format(
      'create policy "%1$s_insert" on public.%1$I for insert to authenticated
         with check (public.has_workspace_role(workspace_id, array[''owner'', ''admin''])
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_update" on public.%1$I for update to authenticated
         using (public.has_workspace_role(workspace_id, array[''owner'', ''admin'']))
         with check (public.has_workspace_role(workspace_id, array[''owner'', ''admin''])
                     and public.workspace_plan(workspace_id) <> ''free'')', t);
    execute format(
      'create policy "%1$s_delete" on public.%1$I for delete to authenticated
         using (public.has_workspace_role(workspace_id, array[''owner'', ''admin'']))', t);
  end loop;
end;
$$;

-- Time off: members submit, admins review (finer rules in the trigger above).
create policy "time_off_select" on public.time_off_requests for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "time_off_insert" on public.time_off_requests for insert to authenticated
  with check (public.can_write_workspace(workspace_id) and public.workspace_plan(workspace_id) <> 'free');
create policy "time_off_update" on public.time_off_requests for update to authenticated
  using (public.can_write_workspace(workspace_id))
  with check (public.can_write_workspace(workspace_id) and public.workspace_plan(workspace_id) <> 'free');
create policy "time_off_delete" on public.time_off_requests for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- ---------------------------------------------------------------------------
-- Privileges: explicit (don't rely on default privileges). Stock levels are
-- read-only and movements append-only for clients.
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on
  public.inventory_locations, public.products,
  public.departments, public.employees, public.time_off_requests
  to authenticated;
-- Revoke first: Supabase's default privileges may already grant everything.
revoke all on public.product_stock, public.stock_movements from authenticated;
grant select on public.product_stock to authenticated;
grant select, insert on public.stock_movements to authenticated;

grant all on
  public.inventory_locations, public.products, public.product_stock, public.stock_movements,
  public.departments, public.employees, public.time_off_requests
  to service_role;
revoke all on
  public.inventory_locations, public.products, public.product_stock, public.stock_movements,
  public.departments, public.employees, public.time_off_requests
  from anon;

revoke execute on function public.apply_stock_movement() from public, anon, authenticated;
revoke execute on function public.time_off_enforce_rules() from public, anon, authenticated;
revoke execute on function public.workspaces_seed_inventory() from public, anon, authenticated;
