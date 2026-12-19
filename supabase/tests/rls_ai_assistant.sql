-- RLS and integrity test for 20261219160000_ai_assistant.sql.
-- Run against a database with all migrations applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_ai_assistant.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local',  '{"full_name":"Owner A"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'viewer-a@test.local', '{"full_name":"Viewer A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.local',  '{"full_name":"Owner B"}');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon;

set local role authenticated;

-- Workspace B stays on Free.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
insert into t_ids select 'ws_b', id from public.create_workspace('Beta');

-- Free plan: no assistant.
do $$ begin
  begin
    insert into public.ai_conversations (workspace_id, title) values ((select v from t_ids where k='ws_b'), 'Nope');
    raise exception 'free plan conversation insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Workspace A with a viewer, on Business.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
insert into t_ids select 'ws_a', id from public.create_workspace('Acme');
insert into public.workspace_members (workspace_id, user_id, role)
values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-0000000000a2', 'viewer');

reset role;
insert into public.workspace_subscriptions (workspace_id, plan, status)
values ((select v from t_ids where k='ws_a'), 'business', 'active');
set local role authenticated;

-- Owner A starts a conversation with two messages and a usage event.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
with x as (
  insert into public.ai_conversations (workspace_id, title) values ((select v from t_ids where k='ws_a'), 'Overdue?') returning id
) insert into t_ids select 'conv_a', id from x;
insert into public.ai_messages (conversation_id, workspace_id, role, content) values
  ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'), 'user', '[{"type":"text","text":"What is overdue?"}]'),
  ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'), 'assistant', '[{"type":"text","text":"Nothing."}]');
with x as (
  insert into public.ai_usage_events (workspace_id, conversation_id, model)
  values ((select v from t_ids where k='ws_a'), (select v from t_ids where k='conv_a'), 'claude-opus-5-5') returning id
) insert into t_ids select 'usage_a', id from x;

do $$ begin
  if (select count(*) from public.ai_messages where conversation_id = (select v from t_ids where k='conv_a')) <> 2 then
    raise exception 'owner should see both messages';
  end if;
  -- Messages keep insertion order.
  if (select array_agg(role order by seq) from public.ai_messages where conversation_id = (select v from t_ids where k='conv_a'))
     <> array['user', 'assistant'] then
    raise exception 'messages should be ordered by seq';
  end if;
end $$;

-- Messages are append-only.
do $$ begin
  begin
    update public.ai_messages set content = '[]' where conversation_id = (select v from t_ids where k='conv_a');
    raise exception 'message update should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Content must be an array.
do $$ begin
  begin
    insert into public.ai_messages (conversation_id, workspace_id, role, content)
    values ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'), 'user', '{"type":"text"}');
    raise exception 'non-array content should fail';
  exception when check_violation then null; end;
end $$;

-- Token counts can be filled in; the meter row itself cannot be moved.
update public.ai_usage_events set input_tokens = 1200, output_tokens = 300 where id = (select v from t_ids where k='usage_a');
do $$ begin
  begin
    update public.ai_usage_events set created_at = now() - interval '40 days' where id = (select v from t_ids where k='usage_a');
    raise exception 'usage created_at update should fail';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.ai_usage_events where id = (select v from t_ids where k='usage_a');
    raise exception 'usage delete should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Viewer A2: conversations are private, but the usage meter is shared.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
do $$ begin
  if exists (select 1 from public.ai_conversations) then raise exception 'viewer must not see owner conversations'; end if;
  if exists (select 1 from public.ai_messages) then raise exception 'viewer must not see owner messages'; end if;
  if (select count(*) from public.ai_usage_events) <> 1 then raise exception 'viewer should see workspace usage'; end if;
end $$;

-- Viewers may use the assistant themselves.
with x as (
  insert into public.ai_conversations (workspace_id, title) values ((select v from t_ids where k='ws_a'), 'Mine') returning id
) insert into t_ids select 'conv_a2', id from x;

-- The AI provider defaults to Claude, accepts Gemini, rejects anything else,
-- and can't be switched after the conversation starts.
do $$ declare conv uuid; begin
  if (select provider from public.ai_conversations where id = (select v from t_ids where k='conv_a2')) <> 'anthropic' then
    raise exception 'provider should default to anthropic';
  end if;
  insert into public.ai_conversations (workspace_id, title, provider)
  values ((select v from t_ids where k='ws_a'), 'Free', 'gemini') returning id into conv;
  update public.ai_conversations set title = 'Renamed' where id = conv;
  begin
    update public.ai_conversations set provider = 'anthropic' where id = conv;
    raise exception 'changing the provider should fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ai_conversations (workspace_id, title, provider) values ((select v from t_ids where k='ws_a'), 'Bad', 'openai');
    raise exception 'unknown providers should fail';
  exception when check_violation then null; end;
  delete from public.ai_conversations where id = conv;
end $$;

-- ...but cannot write into someone else's conversation, as themselves or as the owner.
do $$ begin
  begin
    insert into public.ai_messages (conversation_id, workspace_id, role, content)
    values ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'), 'user', '[]');
    raise exception 'writing to another user''s conversation should fail';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.ai_messages (conversation_id, workspace_id, user_id, role, content)
    values ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'),
            '00000000-0000-0000-0000-0000000000a1', 'user', '[]');
    raise exception 'impersonating the owner should fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.ai_usage_events (workspace_id, user_id)
    values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-0000000000a1');
    raise exception 'usage rows for another user should fail';
  exception when insufficient_privilege then null; end;
end $$;
-- Deleting someone else's conversation silently affects nothing.
delete from public.ai_conversations where id = (select v from t_ids where k='conv_a');

-- Outsider B sees nothing from workspace A.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
do $$ begin
  if exists (select 1 from public.ai_conversations) then raise exception 'outsider sees conversations'; end if;
  if exists (select 1 from public.ai_usage_events) then raise exception 'outsider sees usage'; end if;
  begin
    insert into public.ai_conversations (workspace_id, title) values ((select v from t_ids where k='ws_a'), 'Intrude');
    raise exception 'outsider conversation insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Anonymous users have no access at all.
set local role anon;
do $$ begin
  begin
    perform 1 from public.ai_conversations;
    raise exception 'anon select should fail';
  exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;

-- After a downgrade, history stays readable and deletable but cannot grow.
reset role;
update public.workspace_subscriptions set status = 'canceled' where workspace_id = (select v from t_ids where k='ws_a');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
do $$ begin
  if (select count(*) from public.ai_messages) <> 2 then raise exception 'history should stay readable after downgrade'; end if;
  begin
    insert into public.ai_messages (conversation_id, workspace_id, role, content)
    values ((select v from t_ids where k='conv_a'), (select v from t_ids where k='ws_a'), 'user', '[]');
    raise exception 'message insert after downgrade should fail';
  exception when insufficient_privilege then null; end;
end $$;
delete from public.ai_conversations where id = (select v from t_ids where k='conv_a');

reset role;
do $$ begin
  if exists (select 1 from public.ai_messages where conversation_id = (select v from t_ids where k='conv_a')) then
    raise exception 'messages should be deleted with their conversation';
  end if;
  if (select conversation_id from public.ai_usage_events where id = (select v from t_ids where k='usage_a')) is not null then
    raise exception 'usage should outlive the conversation';
  end if;
  if (select input_tokens from public.ai_usage_events where id = (select v from t_ids where k='usage_a')) <> 1200 then
    raise exception 'token update should have applied';
  end if;
  if not exists (select 1 from public.ai_conversations where id = (select v from t_ids where k='conv_a2')) then
    raise exception 'viewer conversation should remain';
  end if;
end $$;

select 'rls_ai_assistant: ok' as result;
rollback;
