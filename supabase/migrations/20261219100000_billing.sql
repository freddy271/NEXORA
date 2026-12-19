-- Billing: one subscription record per workspace, synced from Stripe webhooks.
-- Writes happen only from the server with the service role (webhook, checkout).
-- Members can read their workspace's record; nobody can write it from the client.

create table public.workspace_subscriptions (
  workspace_id           uuid primary key references public.workspaces (id) on delete cascade,
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  stripe_price_id        text,
  plan                   text not null default 'free'
                         check (plan in ('free', 'pro', 'business', 'enterprise')),
  status                 text
                         check (status in ('active', 'trialing', 'past_due', 'unpaid', 'canceled',
                                           'incomplete', 'incomplete_expired', 'paused')),
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  cancel_at              timestamptz,
  trial_end              timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on table public.workspace_subscriptions is
  'Stripe subscription state per workspace. Source of truth is Stripe; written only by the service role.';

alter table public.workspace_subscriptions enable row level security;

create policy "Members can view their workspace subscription"
  on public.workspace_subscriptions
  for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

-- No insert/update/delete policies: only the service role (which bypasses RLS) writes.
revoke insert, update, delete on public.workspace_subscriptions from anon, authenticated;

-- Effective plan for a workspace, matching src/lib/billing/entitlements.ts.
-- Use it in RLS policies to gate paid data at the database level, e.g.
--   using (public.workspace_plan(workspace_id) in ('business', 'enterprise'))
create or replace function public.workspace_plan(ws uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select s.plan
      from public.workspace_subscriptions s
      where s.workspace_id = ws
        and s.status in ('active', 'trialing', 'past_due')
    ),
    'free'
  );
$$;

revoke all on function public.workspace_plan(uuid) from public;
grant execute on function public.workspace_plan(uuid) to authenticated, service_role;
