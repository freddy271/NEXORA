-- RLS smoke test for the billing migration.
-- Run after the migrations, as a superuser:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_billing.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'outsider@test.local');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, service_role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
insert into t_ids select 'ws', id from public.create_workspace('Billing Test');
reset role;

-- No row yet: Free.
do $$ begin
  assert public.workspace_plan((select v from t_ids where k = 'ws')) = 'free', 'no row means free';
end $$;

-- Server (service role) writes an active Business subscription.
set local role service_role;
insert into public.workspace_subscriptions (workspace_id, stripe_customer_id, stripe_subscription_id, plan, status)
values ((select v from t_ids where k = 'ws'), 'cus_test', 'sub_test', 'business', 'active');
reset role;

do $$ begin
  assert public.workspace_plan((select v from t_ids where k = 'ws')) = 'business', 'active business';
end $$;

-- Member can read it.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
do $$ begin
  assert (select count(*) from public.workspace_subscriptions) = 1, 'owner sees subscription';
end $$;

-- Even the owner can't change the plan from the client.
do $$ begin
  begin
    update public.workspace_subscriptions set plan = 'enterprise';
    assert false, 'client update should fail';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.workspace_subscriptions (workspace_id, plan, status)
    values (gen_random_uuid(), 'enterprise', 'active');
    assert false, 'client insert should fail';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Outsider sees nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
do $$ begin
  assert (select count(*) from public.workspace_subscriptions) = 0, 'outsider sees nothing';
end $$;
reset role;

-- Canceled and unpaid fall back to Free; past_due keeps access.
update public.workspace_subscriptions set status = 'canceled';
do $$ begin assert public.workspace_plan((select v from t_ids where k = 'ws')) = 'free', 'canceled'; end $$;
update public.workspace_subscriptions set status = 'unpaid';
do $$ begin assert public.workspace_plan((select v from t_ids where k = 'ws')) = 'free', 'unpaid'; end $$;
update public.workspace_subscriptions set status = 'past_due';
do $$ begin assert public.workspace_plan((select v from t_ids where k = 'ws')) = 'business', 'past_due grace'; end $$;

-- Deleting the workspace (as its owner) removes the subscription row.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
delete from public.workspaces where id = (select v from t_ids where k = 'ws');
do $$ begin assert (select count(*) from public.workspace_subscriptions) = 0, 'cascade'; end $$;

select 'rls_billing: all checks passed' as result;
rollback;
