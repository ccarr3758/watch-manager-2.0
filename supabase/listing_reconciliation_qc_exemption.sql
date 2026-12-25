-- Second Era: allow recording listings that are already live externally.
--
-- The QC listing gate in second_era_assign_watch_ids() rejected ANY new
-- Listed stage/entry without a passed QC PDF, including inventory <->
-- Marketplace reconciliation (Add as Listed / Confirm match for a listing
-- Cameron already published). Those saves could never succeed. This
-- replaces the trigger function with the same gate plus a narrow
-- exemption: a new Listed entry carrying an external listingId and
-- matchSource 'agent-review' or 'marketplace-import' is recording an
-- existing fact, not publishing; the watch remains QC-unverified.
-- App-created listings (no listingId/matchSource) stay gated.
--
-- Run once in the Supabase SQL editor (project second-era-manager).
-- Function replacement only: no data rewrite, no revision bump.
begin;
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
commit;
