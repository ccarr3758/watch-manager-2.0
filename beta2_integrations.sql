-- Optional banking integration setup. Safe additive migration; leaves workspace records untouched.
begin;
create table if not exists public.second_era_bank_tokens (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.second_era_bank_tokens enable row level security;
revoke all on public.second_era_bank_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.second_era_bank_tokens to service_role;
commit;
