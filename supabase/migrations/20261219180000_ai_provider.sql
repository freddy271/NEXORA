-- AI assistant: remember which AI service each conversation runs on.
-- Stored messages are in that provider's own format (Claude content blocks or
-- Gemini parts), so a conversation always continues on the provider it began on.
alter table public.ai_conversations
  add column provider text not null default 'anthropic'
  check (provider in ('anthropic', 'gemini'));

-- Conversations are created with a provider and it never changes. The
-- authenticated role keeps its column-wide update grant from the first
-- migration, so block changes with a trigger instead of re-granting columns.
create or replace function public.ai_conversations_keep_provider()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.provider is distinct from old.provider then
    raise exception 'A conversation''s AI provider cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger ai_conversations_keep_provider
  before update of provider on public.ai_conversations
  for each row execute function public.ai_conversations_keep_provider();
