-- Second Era 6.5.19: additive, repeatable migration. Back up existing workspace first.
-- The owner-scoped internal ID -> public ID registry is authoritative; no client writes.
begin;
create table if not exists public.second_era_watch_id_registry (
  owner_id uuid not null,
  internal_id text not null,
  serial bigint not null check(serial > 0),
  primary key(owner_id, internal_id),
  unique(owner_id,serial)
);
alter table public.second_era_watch_id_registry enable row level security;
revoke all on public.second_era_watch_id_registry from anon, authenticated;
create or replace function public.second_era_assign_watch_ids()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare rec record; n bigint; idmap jsonb; oldw jsonb; work jsonb; approval jsonb; neww jsonb; new_listing boolean; reconciled boolean;
begin
  if tg_op='UPDATE' and new.owner_id is distinct from old.owner_id then
    raise exception 'Workspace owner cannot be changed';
  end if;
  -- Workspace UPDATE already locks its row; also serialize ID allocation per owner on insert.
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 1989));
  select coalesce(max(serial),0) into n from public.second_era_watch_id_registry where owner_id=new.owner_id;
  -- Retain existing IDs permanently, including deleted watches. Oldest acquisition first, stable ID tie-break.
  for rec in
    select w->>'id' as internal_id, min(nullif(w->>'purchaseDate','')) as acquired
    from jsonb_array_elements(coalesce(new.payload->'watches','[]'::jsonb)) w
    where nullif(w->>'id','') is not null group by w->>'id'
    order by acquired nulls last, internal_id
  loop
    if not exists(select 1 from public.second_era_watch_id_registry r where r.owner_id=new.owner_id and r.internal_id=rec.internal_id) then
      n:=n+1;
      insert into public.second_era_watch_id_registry values(new.owner_id,rec.internal_id,n);
    end if;
  end loop;
  select coalesce(jsonb_object_agg(internal_id,'SE-'||lpad(serial::text,greatest(6,length(serial::text)),'0')),'{}'::jsonb)
    into idmap from public.second_era_watch_id_registry where owner_id=new.owner_id;
  select coalesce(jsonb_agg(w || jsonb_build_object('watchNumber', idmap->>(w->>'id')) order by ord),'[]'::jsonb)
    into work from jsonb_array_elements(coalesce(new.payload->'watches','[]'::jsonb)) with ordinality a(w,ord);
  new.payload:=jsonb_set(new.payload,'{watches}',work,true);
  -- Existing order records retain their internal foreign key; display ID comes from registry.
  if jsonb_typeof(new.payload->'orders')='array' then
    select coalesce(jsonb_agg(case when idmap ? (v->>'watchId') then v||jsonb_build_object('watchNumber',idmap->>(v->>'watchId')) else v end order by ord),'[]'::jsonb)
      into work from jsonb_array_elements(new.payload->'orders') with ordinality a(v,ord);
    new.payload:=jsonb_set(new.payload,'{orders}',work,true);
  end if;
  if jsonb_typeof(new.payload->'parts')='array' then
    select coalesce(jsonb_agg(case when idmap ? (v->>'donorId') then v||jsonb_build_object('donorWatchNumber',idmap->>(v->>'donorId')) else v end order by ord),'[]'::jsonb)
      into work from jsonb_array_elements(new.payload->'parts') with ordinality a(v,ord);
    new.payload:=jsonb_set(new.payload,'{parts}',work,true);
  end if;
  -- Prevent concurrent duplicate originals from being recorded against different watches.
  if exists (
    select 1 from jsonb_array_elements(new.payload->'watches') w
    cross join lateral jsonb_array_elements(coalesce(w->'documents','[]'::jsonb)) d
    where d->>'kind' like 'Original %' and nullif(d->>'sha256','') is not null
    group by d->>'sha256' having count(*)>1
  ) then raise exception 'Duplicate original bench document'; end if;
  -- Require the linked passed report for NEW listing transitions (legacy listings remain intact).
  -- Prevent an older client from re-authorizing a listing without the new workflow.
  for rec in select w from jsonb_array_elements(new.payload->'watches') w loop
    neww:=rec.w; oldw:=null;
    if tg_op='UPDATE' then
      select w into oldw from jsonb_array_elements(coalesce(old.payload->'watches','[]'::jsonb)) w
       where w->>'id'=neww->>'id';
    end if;
    -- Recording a listing that is ALREADY live externally (inventory <->
    -- Marketplace reconciliation: matched to an existing watch, or imported
    -- as a new watch from the listing) is not publishing a new listing, so
    -- it is exempt from the QC gate; the watch stays QC-unverified until a
    -- real QC run passes. App-created listings carry no external listingId
    -- / matchSource and remain gated.
    reconciled := exists (select 1 from jsonb_array_elements(coalesce(neww->'listings','[]'::jsonb)) l
                  where l->>'status'='Listed'
                    and nullif(l->>'listingId','') is not null
                    and l->>'matchSource' in ('agent-review','marketplace-import')
                    and not exists
                    (select 1 from jsonb_array_elements(coalesce(oldw->'listings','[]'::jsonb)) prev
                     where prev->>'status'='Listed' and prev->>'platform'=l->>'platform'));
    new_listing := ((neww->>'stage'='Listed' and coalesce(oldw->>'stage','')<>'Listed') and not reconciled)
       or exists (select 1 from jsonb_array_elements(coalesce(neww->'listings','[]'::jsonb)) l
                  where l->>'status'='Listed'
                    and not (nullif(l->>'listingId','') is not null
                             and l->>'matchSource' in ('agent-review','marketplace-import'))
                    and not exists
                    (select 1 from jsonb_array_elements(coalesce(oldw->'listings','[]'::jsonb)) prev
                     where prev->>'status'='Listed' and prev->>'platform'=l->>'platform'));
    if new_listing then
      approval:=neww->'qcApproval';
      if approval is null or approval->>'invalidatedAt' is not null
       or nullif(approval->>'reportPath','') is null
       or not exists (
           select 1 from jsonb_array_elements(coalesce(neww->'qcHistory','[]'::jsonb)) qc
           where qc->>'id'=approval->>'sessionId' and qc->>'passed'='true'
             and qc->>'invalidatedAt' is null and qc->'report'->>'path'=approval->>'reportPath')
       or not exists (select 1 from storage.objects o
          where o.bucket_id='second-era-watch-documents' and o.name=approval->>'reportPath'
          and split_part(o.name,'/',1)=new.owner_id::text)
      then raise exception 'New listing requires a passed QC run and its saved PDF report'; end if;
    end if;
  end loop;
  -- Marker observed by the new client so it fails closed if migration is missing.
  new.payload:=jsonb_set(new.payload,'{watchTraceabilityVersion}','1'::jsonb,true);
  return new;
end $$;
revoke all on function public.second_era_assign_watch_ids() from public, anon, authenticated;
drop trigger if exists second_era_watch_ids on public.second_era_workspaces;
create trigger second_era_watch_ids before insert or update of payload on public.second_era_workspaces
for each row execute function public.second_era_assign_watch_ids();
-- All current inventory, including sold/donor records; rerunning does not increment revisions again.
update public.second_era_workspaces
set payload=payload, revision=revision+1
where payload->>'watchTraceabilityVersion' is distinct from '1'
   or exists (select 1 from jsonb_array_elements(coalesce(payload->'watches','[]'::jsonb)) w
              where nullif(w->>'watchNumber','') is null);
-- Original scans/reports: private owner-only object access via authenticated Supabase session.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('second-era-watch-documents','second-era-watch-documents',false,15728640,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do nothing;
drop policy if exists second_era_docs_select on storage.objects;
create policy second_era_docs_select on storage.objects for select to authenticated
using(bucket_id='second-era-watch-documents' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists second_era_docs_insert on storage.objects;
create policy second_era_docs_insert on storage.objects for insert to authenticated
with check(bucket_id='second-era-watch-documents' and (storage.foldername(name))[1]=auth.uid()::text);
-- 6.5.20: independent, private cloud checkpoints, one active lot per browser/device.
-- Each watch has its own draft row; slot -1 contains only the resume cursor and purchase setup.
create table if not exists public.second_era_lot_drafts (
  owner_id uuid not null,
  device_id text not null check(length(device_id) between 1 and 160),
  lot_id text not null check(length(lot_id) between 1 and 160),
  slot integer not null check(slot between -1 and 99),
  payload jsonb not null check(jsonb_typeof(payload)='object'),
  primary key(owner_id,device_id,slot)
);
alter table public.second_era_lot_drafts enable row level security;
revoke all on public.second_era_lot_drafts from public, anon;
grant select, insert, update, delete on public.second_era_lot_drafts to authenticated;
drop policy if exists second_era_lot_draft_owner on public.second_era_lot_drafts;
create policy second_era_lot_draft_owner on public.second_era_lot_drafts
  for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());

-- The final operation appends all records atomically to the current workspace, not to a
-- stale client copy. Photos are read from the already-synced per-watch rows. No full
-- photo-heavy request or response is needed for the commit itself.
create or replace function public.second_era_commit_watch_lot(
  p_device_id text, p_lot_id text, p_records jsonb
) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
  actor uuid:=auth.uid(); ws record; meta jsonb; requested_count int;
  found_count int; i int; rec jsonb; draft_entry jsonb; new_watches jsonb:='[]'::jsonb;
  next_rev bigint;
begin
  if actor is null then raise exception 'Sign in required'; end if;
  if p_device_id is null or p_lot_id is null or length(p_device_id) not between 1 and 160
    or length(p_lot_id) not between 1 and 160
    or jsonb_typeof(p_records) is distinct from 'array' then raise exception 'Invalid lot'; end if;
  requested_count:=jsonb_array_length(p_records);
  if requested_count not between 2 and 100 then raise exception 'Invalid lot count'; end if;
  select owner_id,revision,payload into ws from public.second_era_workspaces
    where owner_id=actor for update;
  if not found then raise exception 'Workspace missing'; end if;
  select count(*) into found_count from jsonb_array_elements(ws.payload->'watches') w
    where w->>'lotId'=p_lot_id or w->>'id' in (select r->>'id' from jsonb_array_elements(p_records) r);
  if found_count>0 then
    if found_count=requested_count and not exists(
      select 1 from generate_series(0,requested_count-1) idx
      where not exists(select 1 from jsonb_array_elements(ws.payload->'watches') w
        where w->>'lotId'=p_lot_id and w->>'id'=p_lot_id||'_'||idx::text)
    ) then
      return jsonb_build_object('revision',ws.revision,'count',requested_count,'alreadyCommitted',true);
    end if;
    raise exception 'Partial or conflicting lot already exists';
  end if;
  select d.payload into meta from public.second_era_lot_drafts d
    where d.owner_id=actor and d.device_id=p_device_id and d.lot_id=p_lot_id and d.slot=-1;
  if meta is null or meta->>'mode' is distinct from 'review'
    or meta->'setup'->>'lotId' is distinct from p_lot_id
    or meta->'setup'->>'count' is distinct from requested_count::text
  then raise exception 'Finish and sync the lot draft before saving'; end if;
  for i in 0..requested_count-1 loop
    rec:=p_records->i;
    select d.payload->'entry' into draft_entry from public.second_era_lot_drafts d
      where d.owner_id=actor and d.device_id=p_device_id and d.lot_id=p_lot_id and d.slot=i;
    if draft_entry is null or nullif(btrim(draft_entry->>'model'),'') is null
      or rec->>'id' is distinct from p_lot_id||'_'||i::text
      or rec->>'lotId' is distinct from p_lot_id
      or rec->>'lotIndex' is distinct from (i+1)::text
      or rec->>'lotCount' is distinct from requested_count::text
      or rec->>'model' is distinct from btrim(draft_entry->>'model')
      or jsonb_typeof(draft_entry->'photos') is distinct from 'object'
      or rec->>'stage' is distinct from 'Sourced'
    then raise exception 'Lot member % has not synced or is invalid', i+1; end if;
    new_watches:=new_watches||jsonb_build_array(rec||jsonb_build_object('photos',draft_entry->'photos'));
  end loop;
  update public.second_era_workspaces set
    payload=jsonb_set(ws.payload,'{watches}',new_watches||(ws.payload->'watches'),true),
    revision=ws.revision+1
    where owner_id=actor and revision=ws.revision
    returning revision into next_rev;
  if not found then raise exception 'Workspace changed; retry'; end if;
  return jsonb_build_object('revision',next_rev,'count',requested_count,'alreadyCommitted',false);
end $$;
revoke all on function public.second_era_commit_watch_lot(text,text,jsonb) from public, anon;
grant execute on function public.second_era_commit_watch_lot(text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
