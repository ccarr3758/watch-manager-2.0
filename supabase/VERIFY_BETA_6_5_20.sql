-- Optional read-only verification after the migration commits. Run in SQL Editor.
select count(*) as watches, count(w->>'watchNumber') as assigned,
       count(distinct (owner_id::text||':'||(w->>'watchNumber'))) as unique_assigned
from public.second_era_workspaces
cross join lateral jsonb_array_elements(payload->'watches') w;
-- All three numbers above must match. Record watch counts before and after migration.
select to_regclass('public.second_era_watch_id_registry') as watch_id_registry,
       to_regclass('public.second_era_lot_drafts') as lot_drafts,
       to_regprocedure('public.second_era_commit_watch_lot(text,text,jsonb)') as atomic_lot_save;
select id,public,file_size_limit from storage.buckets where id='second-era-watch-documents';
select tablename,policyname,roles,cmd from pg_policies
where schemaname='public' and tablename='second_era_lot_drafts';
