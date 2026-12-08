-- Run in the SAME Supabase project configured in Vercel.
-- Additive and rerunnable; does not delete or change inventory, sales, or Plaid tokens.
begin;
create table if not exists public.second_era_found_native (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 state_hash text unique,
 pending text,
 connection text,
 business_id text
);
alter table public.second_era_found_native add column if not exists state_hash text;
alter table public.second_era_found_native add column if not exists pending text;
alter table public.second_era_found_native add column if not exists connection text;
alter table public.second_era_found_native add column if not exists business_id text;
create unique index if not exists second_era_found_native_state_hash_idx on public.second_era_found_native(state_hash);
alter table public.second_era_found_native enable row level security;
revoke all on public.second_era_found_native from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update, delete on public.second_era_found_native to service_role;
grant select, update on public.second_era_workspaces to service_role;
notify pgrst, 'reload schema';
commit;
-- Non-sensitive setup verification (all privileges should be true; table should exist).
select to_regclass('public.second_era_found_native') as found_table,
 has_table_privilege('service_role','public.second_era_found_native','SELECT') as service_can_read,
 has_table_privilege('service_role','public.second_era_found_native','INSERT') as service_can_insert,
 has_table_privilege('service_role','public.second_era_found_native','UPDATE') as service_can_update,
 not has_table_privilege('authenticated','public.second_era_found_native','SELECT') as browser_cannot_read;
