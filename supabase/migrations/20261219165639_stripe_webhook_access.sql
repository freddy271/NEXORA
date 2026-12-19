grant select, insert, update on table public.workspace_subscriptions to service_role;
create trigger workspace_subscriptions_set_updated_at
  before update on public.workspace_subscriptions
  for each row execute function public.set_updated_at();
