-- RLS, totals and integrity test for 20261219120000_finance.sql.
-- Run against a database with all migrations applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_finance.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'fin-owner-a@test.local',  '{"full_name":"Owner A"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'fin-viewer-a@test.local', '{"full_name":"Viewer A"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'fin-owner-b@test.local',  '{"full_name":"Owner B"}');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon;

set local role authenticated;

-- Workspace B is on Free: expenses and payments work, invoices do not.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', true);
insert into t_ids select 'ws_b', id from public.create_workspace('Beta');
insert into public.expenses (workspace_id, amount, category, description)
values ((select v from t_ids where k='ws_b'), 49.99, 'software', 'Free plan expense');
insert into public.payments (workspace_id, amount) values ((select v from t_ids where k='ws_b'), 100);
do $$ begin
  begin
    perform public.save_invoice((select v from t_ids where k='ws_b'), null, 'invoice', '{}'::jsonb,
      '[{"description":"x","quantity":1,"unit_price":10}]'::jsonb);
    raise exception 'free plan invoice should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Workspace A on Pro, with a viewer
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);
insert into t_ids select 'ws_a', id from public.create_workspace('Acme');
insert into public.workspace_members (workspace_id, user_id, role)
values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-0000000000f2', 'viewer');
reset role;
insert into public.workspace_subscriptions (workspace_id, plan, status)
values ((select v from t_ids where k='ws_a'), 'pro', 'active');
set local role authenticated;

do $$ begin
  assert (select count(*) from public.expenses) = 0, 'cannot see other workspace expenses';
  assert (select count(*) from public.payments) = 0, 'cannot see other workspace payments';
end $$;

with x as (
  insert into public.companies (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'Northwind') returning id
) insert into t_ids select 'company', id from x;

-- Invoice with two lines: 2 x 100 @ 10% tax + 1 x 50.5 no tax, discount 10
insert into t_ids select 'inv', public.save_invoice(
  (select v from t_ids where k='ws_a'), null, 'invoice',
  jsonb_build_object('company_id', (select v from t_ids where k='company'), 'discount', 10,
                     'issue_date', '2026-01-01', 'due_date', '2026-01-31'),
  '[{"description":"Design","quantity":2,"unit_price":100,"tax_rate":10},
    {"description":"Hosting","quantity":1,"unit_price":50.5,"tax_rate":0}]'::jsonb);

do $$
declare r public.invoices;
begin
  select * into r from public.invoices where id = (select v from t_ids where k='inv');
  assert r.number = 'INV-0001', 'first invoice number: ' || r.number;
  assert r.subtotal = 250.50, 'subtotal ' || r.subtotal;
  assert r.tax_total = 20.00, 'tax ' || r.tax_total;
  assert r.total = 260.50, 'total ' || r.total;
  assert r.status = 'draft' and r.sent_at is null, 'draft';
  assert (select count(*) from public.invoice_items where invoice_id = r.id) = 2, 'two items';
end $$;

-- Totals cannot be forged by the client
update public.invoices set total = 1, subtotal = 1, amount_paid = 999 where id = (select v from t_ids where k='inv');
do $$ begin
  assert (select total from public.invoices where id = (select v from t_ids where k='inv')) = 260.50, 'total recomputed';
  assert (select amount_paid from public.invoices where id = (select v from t_ids where k='inv')) = 0, 'paid recomputed';
end $$;

-- Mark sent, pay partially, then fully
update public.invoices set status = 'sent' where id = (select v from t_ids where k='inv');
insert into public.payments (workspace_id, invoice_id, amount)
values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv'), 60.50);
do $$
declare r public.invoices;
begin
  select * into r from public.invoices where id = (select v from t_ids where k='inv');
  assert r.status = 'partial' and r.amount_paid = 60.50 and r.sent_at is not null, 'partial: ' || r.status;
  assert (select company_id from public.payments where invoice_id = r.id) = r.company_id, 'payment inherits client';
end $$;

do $$ begin
  begin
    insert into public.payments (workspace_id, invoice_id, amount)
    values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv'), 500);
    raise exception 'overpayment should fail';
  exception when check_violation then null; end;
  begin
    update public.invoices set status = 'void' where id = (select v from t_ids where k='inv');
    raise exception 'void with payments should fail';
  exception when check_violation then null; end;
end $$;

insert into public.payments (workspace_id, invoice_id, amount)
values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv'), 200);
do $$ begin
  assert (select status from public.invoices where id = (select v from t_ids where k='inv')) = 'paid', 'paid';
  assert (select paid_at is not null from public.invoices where id = (select v from t_ids where k='inv')), 'paid_at';
end $$;

-- Deleting a payment reopens the invoice
delete from public.payments where amount = 200;
do $$ begin
  assert (select status from public.invoices where id = (select v from t_ids where k='inv')) = 'partial', 'back to partial';
  assert (select paid_at is null from public.invoices where id = (select v from t_ids where k='inv')), 'paid_at cleared';
end $$;

-- Editing lines recomputes; discount larger than total is rejected
select public.save_invoice((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv'), 'invoice',
  jsonb_build_object('company_id', (select v from t_ids where k='company'), 'issue_date', '2026-01-01'),
  '[{"description":"Retainer","quantity":1,"unit_price":1000}]'::jsonb);
do $$ begin
  assert (select total from public.invoices where id = (select v from t_ids where k='inv')) = 1000, 'edited total';
  assert (select count(*) from public.invoice_items where invoice_id = (select v from t_ids where k='inv')) = 1, 'items replaced';
  begin
    perform public.save_invoice((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv'), 'invoice',
      '{"discount": 5000}'::jsonb, '[{"description":"x","quantity":1,"unit_price":10}]'::jsonb);
    raise exception 'oversized discount should fail';
  exception when check_violation then null; end;
end $$;

-- Estimates: own numbering, no payments, no invoice-only statuses
insert into t_ids select 'est', public.save_invoice(
  (select v from t_ids where k='ws_a'), null, 'estimate', '{}'::jsonb,
  '[{"description":"Website","quantity":1,"unit_price":5000}]'::jsonb);
do $$ begin
  assert (select number from public.invoices where id = (select v from t_ids where k='est')) = 'EST-0001', 'estimate number';
  begin
    insert into public.payments (workspace_id, invoice_id, amount)
    values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='est'), 10);
    raise exception 'payment on estimate should fail';
  exception when check_violation then null; end;
  begin
    update public.invoices set status = 'paid' where id = (select v from t_ids where k='est');
    raise exception 'estimate cannot be paid';
  exception when check_violation then null; end;
  begin
    update public.invoices set kind = 'invoice' where id = (select v from t_ids where k='est');
    raise exception 'kind change should fail';
  exception when check_violation then null; end;
end $$;
update public.invoices set status = 'sent' where id = (select v from t_ids where k='est');

-- Second invoice gets the next number; duplicate numbers are rejected
insert into t_ids select 'inv2', public.save_invoice(
  (select v from t_ids where k='ws_a'), null, 'invoice', '{"due_date":"2000-01-01","issue_date":"2000-01-01"}'::jsonb,
  '[{"description":"Old work","quantity":1,"unit_price":300}]'::jsonb);
update public.invoices set status = 'sent' where id = (select v from t_ids where k='inv2');
do $$ begin
  assert (select number from public.invoices where id = (select v from t_ids where k='inv2')) = 'INV-0002', 'second number ' || (select number from public.invoices where id = (select v from t_ids where k='inv2'));
  begin
    perform public.save_invoice((select v from t_ids where k='ws_a'), null, 'invoice', '{"number":"INV-0001"}'::jsonb, '[]'::jsonb);
    raise exception 'duplicate number should fail';
  exception when unique_violation then null; end;
end $$;

-- Cannot link to another workspace's company
do $$ begin
  begin
    insert into public.payments (workspace_id, amount, company_id)
    values ((select v from t_ids where k='ws_a'), 5, gen_random_uuid());
    raise exception 'cross-workspace link should fail';
  exception when foreign_key_violation then null; end;
end $$;

insert into public.expenses (workspace_id, amount, category, description, spent_on)
values ((select v from t_ids where k='ws_a'), 120, 'software', 'Design tools', current_date),
       ((select v from t_ids where k='ws_a'), 80, 'travel', 'Train', current_date);
insert into public.payments (workspace_id, amount, received_on)
values ((select v from t_ids where k='ws_a'), 400, current_date);

-- Overview aggregates
do $$
declare o jsonb := public.finance_overview((select v from t_ids where k='ws_a'), 6);
begin
  assert (o ->> 'expenses_this_month')::numeric = 200, 'expenses this month ' || (o ->> 'expenses_this_month');
  assert (o ->> 'income_this_month')::numeric = 460.50, 'income this month ' || (o ->> 'income_this_month');
  assert (o ->> 'outstanding_total')::numeric = 939.50 + 300, 'outstanding ' || (o ->> 'outstanding_total');
  assert (o ->> 'outstanding_count')::int = 2, 'outstanding count';
  assert (o ->> 'overdue_total')::numeric = 300, 'overdue ' || (o ->> 'overdue_total');
  assert (o ->> 'open_estimates_total')::numeric = 5000, 'open estimates';
  assert jsonb_array_length(o -> 'monthly') = 6, 'six months';
  assert (o -> 'expenses_by_category_ytd' -> 0 ->> 'category') = 'software', 'top category';
end $$;

-- Viewer reads but cannot write
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);
do $$ begin
  assert (select count(*) from public.invoices) = 3, 'viewer reads invoices';
  begin
    insert into public.expenses (workspace_id, amount, description) values ((select v from t_ids where k='ws_a'), 1, 'viewer');
    raise exception 'viewer insert should fail';
  exception when insufficient_privilege then null; end;
  delete from public.payments;
  update public.invoices set notes = 'hacked';
  assert (select count(*) from public.payments where workspace_id = (select v from t_ids where k='ws_a')) = 2, 'viewer delete no-op';
  assert (select count(*) from public.invoices where notes = 'hacked') = 0, 'viewer update no-op';
end $$;

-- Owner deletes the invoice: payments are kept and unlinked
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);
delete from public.invoices where id = (select v from t_ids where k='inv');
do $$ begin
  assert (select count(*) from public.payments where amount = 60.50 and invoice_id is null) = 1, 'payment kept';
  assert (select count(*) from public.invoice_items where invoice_id = (select v from t_ids where k='inv')) = 0, 'items gone';
end $$;

-- Downgrade to Free: invoices stay readable, but cannot be edited
reset role;
update public.workspace_subscriptions set plan = 'free' where workspace_id = (select v from t_ids where k='ws_a');
set local role authenticated;
do $$ begin
  begin
    update public.invoices set notes = 'after downgrade' where id = (select v from t_ids where k='inv2');
    raise exception 'free plan invoice edit should fail';
  exception when insufficient_privilege then null; end;
end $$;
-- ...while payments on existing invoices still update their status
insert into public.payments (workspace_id, invoice_id, amount)
values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='inv2'), 300);
do $$ begin
  assert (select status from public.invoices where id = (select v from t_ids where k='inv2')) = 'paid', 'paid after downgrade';
end $$;

-- anon has no access
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.invoices;
    raise exception 'anon read should fail';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
-- Workspace deletion cascades cleanly
delete from public.workspaces where id = (select v from t_ids where k='ws_a');

select 'rls_finance: all checks passed' as result;
rollback;
