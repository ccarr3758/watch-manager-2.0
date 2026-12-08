-- Additive, private native Found OAuth state. Existing Plaid tokens remain unchanged.
begin;
create table if not exists public.second_era_found_native (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 state_hash text unique,
 pending text,
 connection text,
 business_id text
);
alter table public.second_era_found_native enable row level security;
revoke all on public.second_era_found_native from public, anon, authenticated;
grant select, insert, update, delete on public.second_era_found_native to service_role;
grant select, update on public.second_era_workspaces to service_role;
commit;
