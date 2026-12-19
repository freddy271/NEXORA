-- =============================================================================
-- AI Assistant: conversations, messages and monthly usage metering.
--
-- Depends on 20261219000000_foundation.sql (workspaces, is_workspace_member),
-- 20261219100000_billing.sql (workspace_plan) and
-- 20261219110000_core_modules.sql (set_updated_at).
--
-- Design notes
-- * Conversations are private to the user who started them, inside one
--   workspace. Other members (owners included) cannot read them.
-- * ai_messages.content stores the exact Claude API content blocks (text,
--   tool_use, tool_result, thinking) so a conversation can be replayed to the
--   API unchanged. Rows are append-only: there is no update policy.
-- * ai_usage_events has one row per question sent to the assistant. The server
--   counts this month's rows against PLANS[plan].limits.aiRequestsPerMonth in
--   src/lib/billing/plans.ts before calling the API.
-- * Starting a conversation or sending a message needs a plan with the
--   "aiAssistant" feature (Business and Enterprise in plans.ts). Keep the plan
--   list below in sync with plans.ts. After a downgrade, history stays
--   readable and deletable.
-- =============================================================================

create or replace function public.workspace_has_ai(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.workspace_plan(ws) in ('business', 'enterprise');
$$;
revoke all on function public.workspace_has_ai(uuid) from public;
grant execute on function public.workspace_has_ai(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Conversations
-- ---------------------------------------------------------------------------
create table public.ai_conversations (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title        text not null default 'New conversation'
               check (char_length(btrim(title)) between 1 and 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id, user_id)
);
create index ai_conversations_owner_idx on public.ai_conversations (workspace_id, user_id, updated_at desc);

create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Messages (one row per Claude API message)
-- ---------------------------------------------------------------------------
create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  -- Insertion order: messages must be replayed exactly as they were stored.
  seq             bigint generated always as identity,
  conversation_id uuid not null,
  workspace_id    uuid not null,
  user_id         uuid not null default auth.uid(),
  role            text not null check (role in ('user', 'assistant')),
  content         jsonb not null
                  check (jsonb_typeof(content) = 'array' and octet_length(content::text) <= 1000000),
  created_at      timestamptz not null default now(),
  -- Messages always belong to a conversation of the same workspace and owner.
  foreign key (conversation_id, workspace_id, user_id)
    references public.ai_conversations (id, workspace_id, user_id) on delete cascade
);
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, seq);

-- Touch the conversation so the sidebar can sort by last activity.
create or replace function public.ai_messages_touch_conversation()
returns trigger
language plpgsql
as $$
begin
  update public.ai_conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;
create trigger ai_messages_touch after insert on public.ai_messages
  for each row execute function public.ai_messages_touch_conversation();

-- ---------------------------------------------------------------------------
-- Usage metering (one row per question)
-- ---------------------------------------------------------------------------
create table public.ai_usage_events (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null references public.workspaces (id) on delete cascade,
  user_id         uuid references auth.users (id) on delete set null default auth.uid(),
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  model           text check (char_length(model) <= 100),
  input_tokens    integer check (input_tokens >= 0),
  output_tokens   integer check (output_tokens >= 0),
  created_at      timestamptz not null default now()
);
create index ai_usage_events_workspace_idx on public.ai_usage_events (workspace_id, created_at);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.ai_conversations enable row level security;
alter table public.ai_messages      enable row level security;
alter table public.ai_usage_events  enable row level security;

create policy "ai_conversations_select" on public.ai_conversations for select to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "ai_conversations_insert" on public.ai_conversations for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id)
              and public.workspace_has_ai(workspace_id));
create policy "ai_conversations_update" on public.ai_conversations for update to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id))
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "ai_conversations_delete" on public.ai_conversations for delete to authenticated
  using (user_id = auth.uid());

create policy "ai_messages_select" on public.ai_messages for select to authenticated
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy "ai_messages_insert" on public.ai_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id)
              and public.workspace_has_ai(workspace_id));
create policy "ai_messages_delete" on public.ai_messages for delete to authenticated
  using (user_id = auth.uid());

-- Members can see their workspace's usage (for the "N of M requests" meter).
-- Rows are written by the signed-in user and can only gain token counts.
create policy "ai_usage_events_select" on public.ai_usage_events for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "ai_usage_events_insert" on public.ai_usage_events for insert to authenticated
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id)
              and public.workspace_has_ai(workspace_id));
create policy "ai_usage_events_update" on public.ai_usage_events for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Explicit privileges. Supabase's default privileges grant everything on new
-- tables, so start from nothing and grant only what the policies expect.
revoke all on public.ai_conversations, public.ai_messages, public.ai_usage_events from authenticated;
grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, delete on public.ai_messages to authenticated;
grant select, insert, update on public.ai_usage_events to authenticated;
-- Only token counts may change on a usage row; the row itself is the meter.
revoke update on public.ai_usage_events from authenticated;
grant update (model, input_tokens, output_tokens) on public.ai_usage_events to authenticated;

grant all on public.ai_conversations, public.ai_messages, public.ai_usage_events to service_role;
revoke all on public.ai_conversations, public.ai_messages, public.ai_usage_events from anon;
