-- RLS and integrity test for 20261219121000_inventory_employees.sql.
-- Run against a database with all migrations applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_inventory_employees.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'owner-c@test.local',  '{"full_name":"Owner C"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'member-c@test.local', '{"full_name":"Member C"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'viewer-c@test.local', '{"full_name":"Viewer C"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'owner-d@test.local',  '{"full_name":"Owner D"}');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon;

set local role authenticated;

-- Workspace D (free plan)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
insert into t_ids select 'ws_d', id from public.create_workspace('Delta');
do $$ begin
  assert (select count(*) from public.inventory_locations where workspace_id = (select v from t_ids where k='ws_d') and is_default) = 1,
    'default location seeded';
  begin
    insert into public.products (workspace_id, name) values ((select v from t_ids where k='ws_d'), 'Free product');
    raise exception 'free plan product insert should fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.employees (workspace_id, first_name) values ((select v from t_ids where k='ws_d'), 'Free');
    raise exception 'free plan employee insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Workspace C with a member and a viewer
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
insert into t_ids select 'ws_c', id from public.create_workspace('Cobalt');
insert into public.workspace_members (workspace_id, user_id, role) values
  ((select v from t_ids where k='ws_c'), '00000000-0000-0000-0000-0000000000c2', 'member'),
  ((select v from t_ids where k='ws_c'), '00000000-0000-0000-0000-0000000000c3', 'viewer');

-- Pro: team yes, inventory no
reset role;
insert into public.workspace_subscriptions (workspace_id, plan, status)
values ((select v from t_ids where k='ws_c'), 'pro', 'active');
set local role authenticated;

do $$ begin
  begin
    insert into public.products (workspace_id, name) values ((select v from t_ids where k='ws_c'), 'Pro product');
    raise exception 'pro plan product insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Team: departments, employees linked to members, managers
with x as (
  insert into public.departments (workspace_id, name) values ((select v from t_ids where k='ws_c'), 'Operations') returning id
) insert into t_ids select 'dept', id from x;
with x as (
  insert into public.employees (workspace_id, first_name, user_id, department_id)
  values ((select v from t_ids where k='ws_c'), 'Olivia', '00000000-0000-0000-0000-0000000000c1', (select v from t_ids where k='dept'))
  returning id
) insert into t_ids select 'emp_owner', id from x;
with x as (
  insert into public.employees (workspace_id, first_name, user_id, manager_id)
  values ((select v from t_ids where k='ws_c'), 'Max', '00000000-0000-0000-0000-0000000000c2', (select v from t_ids where k='emp_owner'))
  returning id
) insert into t_ids select 'emp_member', id from x;
update public.departments set manager_id = (select v from t_ids where k='emp_owner') where id = (select v from t_ids where k='dept');

do $$ begin
  -- Only workspace members can be linked
  begin
    insert into public.employees (workspace_id, first_name, user_id)
    values ((select v from t_ids where k='ws_c'), 'Outsider', '00000000-0000-0000-0000-0000000000d1');
    raise exception 'linking a non-member should fail';
  exception when foreign_key_violation then null; end;
  -- One employee per member
  begin
    insert into public.employees (workspace_id, first_name, user_id)
    values ((select v from t_ids where k='ws_c'), 'Dup', '00000000-0000-0000-0000-0000000000c2');
    raise exception 'duplicate member link should fail';
  exception when unique_violation then null; end;
end $$;

-- Member: reads team, cannot edit employees, submits own time off, cannot approve
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
do $$ begin
  assert (select count(*) from public.employees) = 2, 'member reads employees';
  update public.employees set job_title = 'CEO';
  assert (select count(*) from public.employees where job_title = 'CEO') = 0, 'member cannot edit employees';
  begin
    insert into public.time_off_requests (workspace_id, employee_id, start_date, end_date, days, status)
    values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='emp_member'), '2027-01-04', '2027-01-08', 5, 'approved');
    raise exception 'member self-approval should fail';
  exception when insufficient_privilege then null; end;
end $$;
with x as (
  insert into public.time_off_requests (workspace_id, employee_id, start_date, end_date, days)
  values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='emp_member'), '2027-01-04', '2027-01-08', 5)
  returning id
) insert into t_ids select 'pto', id from x;
do $$ begin
  begin
    update public.time_off_requests set status = 'approved' where id = (select v from t_ids where k='pto');
    raise exception 'member approval should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Owner approves; reviewer is stamped; member can no longer change it
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
update public.time_off_requests set status = 'approved' where id = (select v from t_ids where k='pto');
do $$ begin
  assert (select reviewed_by = '00000000-0000-0000-0000-0000000000c1' and reviewed_at is not null
          from public.time_off_requests where id = (select v from t_ids where k='pto')), 'reviewer stamped';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);
do $$ begin
  begin
    update public.time_off_requests set status = 'cancelled' where id = (select v from t_ids where k='pto');
    raise exception 'member cannot cancel an approved request';
  exception when insufficient_privilege then null; end;
end $$;

-- Upgrade C to Business: inventory
reset role;
update public.workspace_subscriptions set plan = 'business' where workspace_id = (select v from t_ids where k='ws_c');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c2', true);

insert into t_ids select 'loc_main', id from public.inventory_locations where workspace_id = (select v from t_ids where k='ws_c');
with x as (
  insert into public.inventory_locations (workspace_id, name) values ((select v from t_ids where k='ws_c'), 'Van') returning id
) insert into t_ids select 'loc_van', id from x;
with x as (
  insert into public.companies (workspace_id, name) values ((select v from t_ids where k='ws_c'), 'Supply Co') returning id
) insert into t_ids select 'supplier', id from x;
with x as (
  insert into public.products (workspace_id, name, sku, cost_price, reorder_point, supplier_id)
  values ((select v from t_ids where k='ws_c'), 'Widget', 'W-1', 2.50, 5, (select v from t_ids where k='supplier'))
  returning id
) insert into t_ids select 'product', id from x;

insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity, created_by)
values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_main'),
        'receive', 10, '00000000-0000-0000-0000-0000000000c1');
insert into public.stock_movements (workspace_id, product_id, location_id, to_location_id, type, quantity)
values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_main'),
        (select v from t_ids where k='loc_van'), 'transfer', 4);
insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity)
values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_van'), 'issue', 1.5);

do $$ begin
  assert (select quantity from public.product_stock where location_id = (select v from t_ids where k='loc_main')) = 6, 'main stock';
  assert (select quantity from public.product_stock where location_id = (select v from t_ids where k='loc_van')) = 2.5, 'van stock';
  assert (select bool_and(created_by = '00000000-0000-0000-0000-0000000000c2') from public.stock_movements), 'created_by forced';
  -- Can't go negative
  begin
    insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity)
    values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_van'), 'issue', 3);
    raise exception 'negative stock should fail';
  exception when raise_exception then null; end;
  assert (select quantity from public.product_stock where location_id = (select v from t_ids where k='loc_van')) = 2.5, 'unchanged after failure';
  -- Stock and ledger are read-only to clients
  begin
    update public.product_stock set quantity = 999;
    raise exception 'direct stock update should fail';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.stock_movements;
    raise exception 'ledger delete should fail';
  exception when insufficient_privilege then null; end;
  -- Locations with history can't be deleted
  begin
    delete from public.inventory_locations where id = (select v from t_ids where k='loc_van');
    raise exception 'deleting a location with history should fail';
  exception when foreign_key_violation then null; end;
  -- Duplicate SKUs (case-insensitive) are rejected
  begin
    insert into public.products (workspace_id, name, sku) values ((select v from t_ids where k='ws_c'), 'Other', 'w-1');
    raise exception 'duplicate sku should fail';
  exception when unique_violation then null; end;
end $$;

-- Deleting the supplier keeps the product (link nulled)
delete from public.companies where id = (select v from t_ids where k='supplier');
do $$ begin
  assert (select supplier_id is null from public.products where id = (select v from t_ids where k='product')), 'supplier unlinked';
end $$;

-- Viewer: reads, cannot write
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c3', true);
do $$ begin
  assert (select count(*) from public.products) = 1, 'viewer reads products';
  assert (select count(*) from public.product_stock) = 2, 'viewer reads stock';
  begin
    insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity)
    values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_main'), 'receive', 1);
    raise exception 'viewer movement should fail';
  exception when insufficient_privilege then null; end;
  assert (select quantity from public.product_stock where location_id = (select v from t_ids where k='loc_main')) = 6, 'viewer did not move stock';
end $$;

-- Outsider (owner of D) sees nothing in C and cannot move its stock
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000d1', true);
do $$ begin
  assert (select count(*) from public.products) = 0, 'outsider sees no products';
  assert (select count(*) from public.employees) = 0, 'outsider sees no employees';
  assert (select count(*) from public.time_off_requests) = 0, 'outsider sees no time off';
  begin
    insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity)
    values ((select v from t_ids where k='ws_c'), (select v from t_ids where k='product'), (select v from t_ids where k='loc_main'), 'issue', 6);
    raise exception 'outsider movement should fail';
  exception when insufficient_privilege then null; end;
  -- Linking D's movement to C's product fails on the composite key
  begin
    insert into public.stock_movements (workspace_id, product_id, location_id, type, quantity)
    values ((select v from t_ids where k='ws_d'), (select v from t_ids where k='product'),
            (select id from public.inventory_locations where workspace_id = (select v from t_ids where k='ws_d')), 'receive', 1);
    raise exception 'cross-workspace movement should fail';
  exception when insufficient_privilege or foreign_key_violation then null; end;
end $$;

-- Member leaves: their employee record stays, unlinked
reset role;
delete from public.workspace_members where user_id = '00000000-0000-0000-0000-0000000000c2';
do $$ begin
  assert (select user_id is null from public.employees where id = (select v from t_ids where k='emp_member')), 'employee unlinked';
  assert (select quantity from public.product_stock where location_id = (select v from t_ids where k='loc_main')) = 6, 'stock intact';
end $$;

select 'rls_inventory_employees: all checks passed' as result;
rollback;
