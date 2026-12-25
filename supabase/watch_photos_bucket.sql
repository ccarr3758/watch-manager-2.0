-- Second Era: private bucket for watch photos copied out of Marketplace
-- listings (agent-ingest downloads the listing thumbnail server-side and
-- uploads it here, so the watch photo is durable instead of an expiring
-- signed Facebook CDN URL).
--
-- Mirrors the second-era-watch-documents pattern: private bucket, objects
-- under <owner_id>/..., owner-only access for the authenticated session.
-- The agent-ingest upload uses the service role (bypasses RLS); the app
-- reads through short-lived signed URLs (createSignedUrl needs select).
--
-- Run once in the Supabase SQL editor (project second-era-manager).
-- Idempotent: safe to re-run. No data rewrite.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('second-era-watch-photos','second-era-watch-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists second_era_photos_select on storage.objects;
create policy second_era_photos_select on storage.objects for select to authenticated
using(bucket_id='second-era-watch-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists second_era_photos_insert on storage.objects;
create policy second_era_photos_insert on storage.objects for insert to authenticated
with check(bucket_id='second-era-watch-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists second_era_photos_update on storage.objects;
create policy second_era_photos_update on storage.objects for update to authenticated
using(bucket_id='second-era-watch-photos' and (storage.foldername(name))[1]=auth.uid()::text)
with check(bucket_id='second-era-watch-photos' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists second_era_photos_delete on storage.objects;
create policy second_era_photos_delete on storage.objects for delete to authenticated
using(bucket_id='second-era-watch-photos' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
