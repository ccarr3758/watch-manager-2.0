-- Second Era: run once in your Supabase project's SQL Editor.
-- Creates NEW private tables; does not alter the old second_era_state backup table.
begin;

create table if not exists public.second_era_workspaces (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0 check (revision >= 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

alter table public.second_era_workspaces enable row level security;
revoke all on public.second_era_workspaces from public, anon, authenticated;
grant select, insert, update on public.second_era_workspaces to authenticated;

drop policy if exists second_era_read_own on public.second_era_workspaces;
create policy second_era_read_own on public.second_era_workspaces
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists second_era_create_own on public.second_era_workspaces;
create policy second_era_create_own on public.second_era_workspaces
  for insert to authenticated with check ((select auth.uid()) = owner_id and revision = 0);
drop policy if exists second_era_update_own on public.second_era_workspaces;
create policy second_era_update_own on public.second_era_workspaces
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create or replace function public.second_era_check_revision()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.owner_id is distinct from old.owner_id or new.revision <> old.revision + 1 then
    raise exception 'Workspace revision must advance by one';
  end if;
  return new;
end;
$$;
drop trigger if exists second_era_revision_guard on public.second_era_workspaces;
create trigger second_era_revision_guard before update on public.second_era_workspaces
  for each row execute function public.second_era_check_revision();

create table if not exists public.second_era_intake_drafts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (length(device_id) between 1 and 128),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (owner_id, device_id)
);

alter table public.second_era_intake_drafts enable row level security;
revoke all on public.second_era_intake_drafts from public, anon, authenticated;
grant select, insert, update, delete on public.second_era_intake_drafts to authenticated;

drop policy if exists second_era_read_own_draft on public.second_era_intake_drafts;
create policy second_era_read_own_draft on public.second_era_intake_drafts
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists second_era_create_own_draft on public.second_era_intake_drafts;
create policy second_era_create_own_draft on public.second_era_intake_drafts
  for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists second_era_update_own_draft on public.second_era_intake_drafts;
create policy second_era_update_own_draft on public.second_era_intake_drafts
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
drop policy if exists second_era_delete_own_draft on public.second_era_intake_drafts;
create policy second_era_delete_own_draft on public.second_era_intake_drafts
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Enable Postgres Changes for committed workspace updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'second_era_workspaces'
     ) then
    alter publication supabase_realtime add table public.second_era_workspaces;
  end if;
end;
$$;
commit;
