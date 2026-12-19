-- =============================================================================
-- Documents: folders and files stored in Supabase Storage, attachable to
-- projects, tasks, companies and deals.
--
-- Depends on 20261219000000_foundation.sql, 20261219100000_billing.sql
-- (public.workspace_plan) and 20261219110000_core_modules.sql
-- (public.can_write_workspace, projects, tasks, companies, deals).
--
-- Upload flow (see src/features/documents/actions.ts)
--   1. The server inserts a `pending` documents row. The storage quota trigger
--      runs here, so an upload can't start once the plan's storage is used up.
--   2. The browser uploads the file to storage at the row's storage_path.
--      Storage policies only accept an object for a pending row that the same
--      user created, so nothing can be written outside that flow.
--   3. public.finalize_document() reads the real size and type from the
--      stored object, re-checks the quota and marks the row `ready`.
--
-- Object paths are "<workspace_id>/<document_id>/<file name>".
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Storage bucket (private). 50 MiB per file; the project-wide storage limit in
-- supabase/config.jsonc (local) or the dashboard (hosted) must be at least
-- this.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 52428800)
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit;

-- ---------------------------------------------------------------------------
-- Folders (nested; deleting a folder is handled by the app, which moves its
-- contents up one level first).
-- ---------------------------------------------------------------------------
create table public.document_folders (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  parent_id    uuid,
  name         text not null check (char_length(btrim(name)) between 1 and 120 and name !~ '[/\\]'),
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, workspace_id)
    references public.document_folders (id, workspace_id) on delete set null (parent_id)
);
create unique index document_folders_sibling_name_idx on public.document_folders
  (workspace_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Documents (one row per stored file)
-- ---------------------------------------------------------------------------
create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  folder_id    uuid,
  name         text not null check (char_length(btrim(name)) between 1 and 255),
  storage_path text not null unique check (char_length(storage_path) <= 1024),
  mime_type    text check (char_length(mime_type) <= 255),
  size_bytes   bigint not null default 0 check (size_bytes between 0 and 52428800),
  status       text not null default 'pending' check (status in ('pending', 'ready')),
  project_id   uuid,
  task_id      uuid,
  company_id   uuid,
  deal_id      uuid,
  uploaded_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id),
  -- The object path is bound to the row, so a row can't point at another
  -- workspace's file.
  check (storage_path like workspace_id::text || '/' || id::text || '/%'),
  foreign key (folder_id, workspace_id)
    references public.document_folders (id, workspace_id) on delete set null (folder_id),
  foreign key (project_id, workspace_id)
    references public.projects (id, workspace_id) on delete set null (project_id),
  foreign key (task_id, workspace_id)
    references public.tasks (id, workspace_id) on delete set null (task_id),
  foreign key (company_id, workspace_id)
    references public.companies (id, workspace_id) on delete set null (company_id),
  foreign key (deal_id, workspace_id)
    references public.deals (id, workspace_id) on delete set null (deal_id)
);
create index documents_workspace_folder_idx on public.documents (workspace_id, folder_id, created_at desc);
create index documents_project_idx on public.documents (project_id) where project_id is not null;
create index documents_task_idx on public.documents (task_id) where task_id is not null;
create index documents_company_idx on public.documents (company_id) where company_id is not null;
create index documents_deal_idx on public.documents (deal_id) where deal_id is not null;

create trigger document_folders_updated_at before update on public.document_folders
  for each row execute function public.set_updated_at();
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Storage quota per plan, mirroring PLANS[*].limits.storageGb in
-- src/lib/billing/plans.ts. Keep the two in sync.
-- ---------------------------------------------------------------------------
create or replace function public.plan_storage_limit_bytes(p_plan text)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case p_plan
    when 'free'       then 1::bigint    * 1024 * 1024 * 1024
    when 'pro'        then 10::bigint   * 1024 * 1024 * 1024
    when 'business'   then 100::bigint  * 1024 * 1024 * 1024
    when 'enterprise' then 1000::bigint * 1024 * 1024 * 1024
    else 1::bigint * 1024 * 1024 * 1024
  end;
$$;

-- Raises plan_limit when adding `extra` bytes would exceed the plan's storage.
create or replace function public.assert_storage_available(ws uuid, extra bigint, exclude_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  used bigint;
  max_bytes bigint := public.plan_storage_limit_bytes(public.workspace_plan(ws));
begin
  perform pg_advisory_xact_lock(hashtext('storage_quota:' || ws::text));
  select coalesce(sum(size_bytes), 0) into used
  from public.documents
  where workspace_id = ws and (exclude_id is null or id <> exclude_id);
  if used + extra > max_bytes then
    raise exception 'Storage limit reached for this plan'
      using errcode = 'P0001', hint = 'plan_limit';
  end if;
end;
$$;
revoke execute on function public.assert_storage_available(uuid, bigint, uuid) from public, anon, authenticated;

create or replace function public.documents_enforce_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Rows the caller may not write are rejected by RLS after this trigger;
  -- skip them so usage is never revealed. Service-role writes are not limited.
  if auth.uid() is null or not public.can_write_workspace(new.workspace_id) then
    return new;
  end if;
  perform public.assert_storage_available(new.workspace_id, new.size_bytes);
  return new;
end;
$$;
create trigger documents_enforce_quota before insert on public.documents
  for each row execute function public.documents_enforce_quota();

-- Total bytes stored by a workspace (members only).
create or replace function public.workspace_storage_used(ws uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select case when public.is_workspace_member(ws)
    then (select coalesce(sum(size_bytes), 0)::bigint from public.documents where workspace_id = ws)
    else null end;
$$;

-- ---------------------------------------------------------------------------
-- Finalize an upload: take size and type from the stored object (never from
-- the client), re-check the quota and mark the document ready.
-- ---------------------------------------------------------------------------
create or replace function public.finalize_document(p_id uuid)
returns public.documents
language plpgsql
security definer
set search_path = public
as $$
declare
  doc public.documents;
  obj_size bigint;
  obj_type text;
begin
  select * into doc from public.documents where id = p_id for update;
  if doc.id is null or doc.uploaded_by is distinct from auth.uid()
     or not public.can_write_workspace(doc.workspace_id) then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  if doc.status = 'ready' then
    return doc;
  end if;

  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype'
    into obj_size, obj_type
  from storage.objects o
  where o.bucket_id = 'documents' and o.name = doc.storage_path;
  if not found then
    raise exception 'The file was not uploaded' using errcode = 'P0002';
  end if;

  perform public.assert_storage_available(doc.workspace_id, coalesce(obj_size, 0), doc.id);

  update public.documents
     set status = 'ready',
         size_bytes = coalesce(obj_size, doc.size_bytes),
         mime_type = coalesce(left(obj_type, 255), doc.mime_type)
   where id = doc.id
  returning * into doc;
  return doc;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.document_folders enable row level security;
alter table public.documents        enable row level security;

create policy "document_folders_select" on public.document_folders for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "document_folders_insert" on public.document_folders for insert to authenticated
  with check (public.can_write_workspace(workspace_id));
create policy "document_folders_update" on public.document_folders for update to authenticated
  using (public.can_write_workspace(workspace_id))
  with check (public.can_write_workspace(workspace_id));
create policy "document_folders_delete" on public.document_folders for delete to authenticated
  using (public.can_write_workspace(workspace_id));

-- Files are on every plan (storage is capped per plan). Linking a file to a
-- CRM record needs a paid plan, like logging CRM activity.
create policy "documents_select" on public.documents for select to authenticated
  using (public.is_workspace_member(workspace_id));
create policy "documents_insert" on public.documents for insert to authenticated
  with check (
    public.can_write_workspace(workspace_id)
    and status = 'pending'
    and (public.workspace_plan(workspace_id) <> 'free' or (company_id is null and deal_id is null))
  );
create policy "documents_update" on public.documents for update to authenticated
  using (public.can_write_workspace(workspace_id))
  with check (
    public.can_write_workspace(workspace_id)
    and (public.workspace_plan(workspace_id) <> 'free' or (company_id is null and deal_id is null))
  );
create policy "documents_delete" on public.documents for delete to authenticated
  using (public.can_write_workspace(workspace_id));

-- ---------------------------------------------------------------------------
-- Storage policies for the "documents" bucket
-- ---------------------------------------------------------------------------

-- Workspace id from an object path, or null when the path isn't ours.
create or replace function public.document_path_workspace(path text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(path, '/', 1)::uuid
  end;
$$;

-- An object may be written only for a pending document the same user created.
create or replace function public.can_upload_document_object(path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.documents d
    where d.storage_path = path
      and d.status = 'pending'
      and d.uploaded_by = auth.uid()
      and public.can_write_workspace(d.workspace_id)
  );
$$;

create policy "documents_objects_select" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and public.is_workspace_member(public.document_path_workspace(name)));
create policy "documents_objects_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and public.can_upload_document_object(name));
create policy "documents_objects_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and public.can_write_workspace(public.document_path_workspace(name)));
-- No update policy: stored files are never overwritten.

-- ---------------------------------------------------------------------------
-- Privileges. Explicit, because new projects don't always auto-grant.
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.document_folders to authenticated;

-- Users may set only these columns. Status, size and type are set by
-- finalize_document(); uploaded_by comes from auth.uid().
grant select, delete on public.documents to authenticated;
revoke insert, update on public.documents from authenticated;
grant insert (id, workspace_id, folder_id, name, storage_path, mime_type, size_bytes,
              project_id, task_id, company_id, deal_id)
  on public.documents to authenticated;
grant update (name, folder_id, project_id, task_id, company_id, deal_id)
  on public.documents to authenticated;

grant all on public.document_folders, public.documents to service_role;
revoke all on public.document_folders, public.documents from anon;

revoke execute on function
  public.finalize_document(uuid),
  public.workspace_storage_used(uuid),
  public.can_upload_document_object(text),
  public.document_path_workspace(text),
  public.plan_storage_limit_bytes(text),
  public.documents_enforce_quota()
from public, anon;
grant execute on function
  public.finalize_document(uuid),
  public.workspace_storage_used(uuid),
  public.can_upload_document_object(text),
  public.document_path_workspace(text),
  public.plan_storage_limit_bytes(text)
to authenticated, service_role;
