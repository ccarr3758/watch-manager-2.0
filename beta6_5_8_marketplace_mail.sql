-- Additive setup; does not modify existing inventory, orders or bank tables.
create table if not exists public.second_era_marketplace_mail (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 provider text check (provider in ('gmail','outlook')),
 encrypted_token text,
 connected_at timestamptz,
 pending_nonce text unique,
 pending_data text
);
alter table public.second_era_marketplace_mail enable row level security;
revoke all on table public.second_era_marketplace_mail from public, anon, authenticated;
grant select, insert, update, delete on table public.second_era_marketplace_mail to service_role;
notify pgrst, 'reload schema';
