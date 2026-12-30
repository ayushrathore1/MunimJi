-- storage.objects is the Postgres version catalogue. Immutable objects per owner.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('munimji-v1','munimji-v1', false, 16777216, array['application/octet-stream']);
create policy munimji_owner_read on storage.objects for select to authenticated
using (bucket_id = 'munimji-v1' and owner_id = (select auth.uid())::text
  and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy munimji_owner_upload on storage.objects for insert to authenticated
with check (bucket_id = 'munimji-v1' and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.mji$');
-- No UPDATE, DELETE or anonymous access. Keep this project dedicated to MunimJi.
commit;
