-- RLS, storage policy and quota test for 20261219150000_documents.sql.
-- Run against a database with all migrations applied (e.g. `supabase db reset`),
-- as a superuser:  psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_documents.sql
-- Everything runs in a transaction that is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local',  '{"full_name":"Owner A"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'viewer-a@test.local', '{"full_name":"Viewer A"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.local',  '{"full_name":"Owner B"}');

create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to authenticated, anon;

set local role authenticated;
-- Hosted storage blocks direct deletes outside the Storage API; allow them here
-- so the delete policies can be tested.
select set_config('storage.allow_delete_query', 'true', false);

-- Workspace B (Free) with a company-less project
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
insert into t_ids select 'ws_b', id from public.create_workspace('Beta');
insert into t_ids values ('doc_b', gen_random_uuid());
insert into public.documents (id, workspace_id, name, storage_path, size_bytes)
select d.v, w.v, 'b.pdf', w.v || '/' || d.v || '/b.pdf', 10
from t_ids d, t_ids w where d.k = 'doc_b' and w.k = 'ws_b';

-- Workspace A (Pro) with a viewer
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
insert into t_ids select 'ws_a', id from public.create_workspace('Acme');
insert into public.workspace_members (workspace_id, user_id, role)
values ((select v from t_ids where k='ws_a'), '00000000-0000-0000-0000-0000000000a2', 'viewer');
reset role;
insert into public.workspace_subscriptions (workspace_id, plan, status)
values ((select v from t_ids where k='ws_a'), 'pro', 'active');
set local role authenticated;

do $$ begin
  assert (select count(*) from public.documents) = 0, 'cannot see other workspace documents';
end $$;

-- Folders
with x as (
  insert into public.document_folders (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'Contracts') returning id
) insert into t_ids select 'folder_a', id from x;
do $$ begin
  begin
    insert into public.document_folders (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'contracts ');
    raise exception 'duplicate sibling folder name should fail';
  exception when unique_violation then null; end;
  begin
    insert into public.document_folders (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'a/b');
    raise exception 'slash in folder name should fail';
  exception when check_violation then null; end;
end $$;

-- A company on Pro, and a document linked to it
with x as (
  insert into public.companies (workspace_id, name) values ((select v from t_ids where k='ws_a'), 'Client Co') returning id
) insert into t_ids select 'company_a', id from x;
insert into t_ids values ('doc_a', gen_random_uuid());
insert into public.documents (id, workspace_id, folder_id, company_id, name, storage_path, mime_type, size_bytes)
select d.v, w.v, (select v from t_ids where k='folder_a'), (select v from t_ids where k='company_a'),
       'contract.pdf', w.v || '/' || d.v || '/contract.pdf', 'application/pdf', 5
from t_ids d, t_ids w where d.k = 'doc_a' and w.k = 'ws_a';

do $$
declare
  ws_a uuid := (select v from t_ids where k='ws_a');
  ws_b uuid := (select v from t_ids where k='ws_b');
  doc_a uuid := (select v from t_ids where k='doc_a');
  doc_b uuid := (select v from t_ids where k='doc_b');
  other uuid := gen_random_uuid();
begin
  -- Path must belong to the row's workspace and id
  begin
    insert into public.documents (id, workspace_id, name, storage_path)
    values (other, ws_a, 'x', ws_b || '/' || other || '/x');
    raise exception 'path in another workspace should fail';
  exception when check_violation then null; end;

  -- Cannot insert into another workspace
  begin
    insert into public.documents (id, workspace_id, name, storage_path)
    values (other, ws_b, 'x', ws_b || '/' || other || '/x');
    raise exception 'insert into other workspace should fail';
  exception when insufficient_privilege then null; end;

  -- Status, size and uploader can't be set or changed directly
  begin
    insert into public.documents (id, workspace_id, name, storage_path, status)
    values (other, ws_a, 'x', ws_a || '/' || other || '/x', 'ready');
    raise exception 'setting status on insert should fail';
  exception when insufficient_privilege then null; end;
  begin
    update public.documents set size_bytes = 0 where id = doc_a;
    raise exception 'updating size should fail';
  exception when insufficient_privilege then null; end;
  begin
    update public.documents set status = 'ready' where id = doc_a;
    raise exception 'updating status should fail';
  exception when insufficient_privilege then null; end;

  -- Rename and move are allowed
  update public.documents set name = 'Signed contract.pdf', folder_id = null where id = doc_a;
  assert (select name from public.documents where id = doc_a) = 'Signed contract.pdf', 'rename works';

  -- Storage: upload only to a pending row's own path
  insert into storage.objects (bucket_id, name, metadata)
  values ('documents', ws_a || '/' || doc_a || '/contract.pdf', '{"size": 1234, "mimetype": "application/pdf"}');
  begin
    insert into storage.objects (bucket_id, name, metadata)
    values ('documents', ws_a || '/' || other || '/stray.bin', '{"size": 1}');
    raise exception 'upload without a pending row should fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, metadata)
    values ('documents', ws_b || '/' || doc_b || '/b.pdf', '{"size": 1}');
    raise exception 'upload into another workspace should fail';
  exception when insufficient_privilege then null; end;

  -- Finalize takes the real size and type from the object
  perform public.finalize_document(doc_a);
  assert (select status from public.documents where id = doc_a) = 'ready', 'finalized';
  assert (select size_bytes from public.documents where id = doc_a) = 1234, 'size from object';
  assert public.workspace_storage_used(ws_a) = 1234, 'usage counts the workspace';
  assert public.workspace_storage_used(ws_b) is null, 'usage hidden from non-members';

  -- Once ready, no more uploads to that path
  begin
    insert into storage.objects (bucket_id, name, metadata)
    values ('documents', ws_a || '/' || doc_a || '/again.pdf', '{"size": 1}');
    raise exception 'upload for a ready row should fail';
  exception when insufficient_privilege then null; end;

  begin
    perform public.finalize_document(doc_b);
    raise exception 'finalizing another workspace document should fail';
  exception when no_data_found then null; end;
end $$;

-- Viewer: reads files, cannot write
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
do $$
declare
  ws_a uuid := (select v from t_ids where k='ws_a');
  other uuid := gen_random_uuid();
begin
  assert (select count(*) from public.documents) = 1, 'viewer sees workspace documents';
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 1, 'viewer can read stored file';
  begin
    insert into public.documents (id, workspace_id, name, storage_path)
    values (other, ws_a, 'x', ws_a || '/' || other || '/x');
    raise exception 'viewer insert should fail';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'documents';
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 1, 'viewer cannot delete files';
  update public.documents set name = 'hacked';
  assert (select count(*) from public.documents where name = 'hacked') = 0, 'viewer cannot rename';
end $$;

-- Free workspace: no CRM links, 1 GiB quota
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
do $$
declare
  ws_b uuid := (select v from t_ids where k='ws_b');
  doc_b uuid := (select v from t_ids where k='doc_b');
  ws_a_company uuid := (select v from t_ids where k='company_a');
  d uuid;
  i int;
begin
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 0, 'cannot read other workspace files';
  begin
    update public.documents set company_id = ws_a_company where id = doc_b;
    raise exception 'linking another workspace company should fail';
  exception when foreign_key_violation or insufficient_privilege then null; end;

  -- 20 x 50 MiB fit in 1 GiB together with the 10-byte file; the 21st doesn't.
  for i in 1..20 loop
    d := gen_random_uuid();
    insert into public.documents (id, workspace_id, name, storage_path, size_bytes)
    values (d, ws_b, 'big', ws_b || '/' || d || '/big', 52428800);
  end loop;
  begin
    d := gen_random_uuid();
    insert into public.documents (id, workspace_id, name, storage_path, size_bytes)
    values (d, ws_b, 'big', ws_b || '/' || d || '/big', 52428800);
    raise exception 'storage quota should block';
  exception when raise_exception then
    assert sqlerrm = 'Storage limit reached for this plan', 'quota error expected, got: ' || sqlerrm;
  end;
end $$;

-- Pro: deleting a folder unlinks its files; anon sees nothing
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
update public.documents set folder_id = (select v from t_ids where k='folder_a');
delete from public.document_folders where id = (select v from t_ids where k='folder_a');
do $$ begin
  assert (select folder_id from public.documents limit 1) is null, 'folder delete keeps files';
end $$;
delete from storage.objects where bucket_id = 'documents';
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'documents') = 0, 'writer can delete files';
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.documents;
    raise exception 'anon should have no access';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select 'rls_documents: all checks passed' as result;
rollback;
