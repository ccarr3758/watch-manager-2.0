-- Additive, safe for current workspace and token. Run once before deploying Beta 6.1.
begin;
alter table public.second_era_bank_tokens add column if not exists item_id text;
alter table public.second_era_bank_tokens add column if not exists webhook_url text;
create unique index if not exists second_era_bank_item_idx on public.second_era_bank_tokens(item_id) where item_id is not null;
grant select, update on public.second_era_workspaces to service_role;
commit;
