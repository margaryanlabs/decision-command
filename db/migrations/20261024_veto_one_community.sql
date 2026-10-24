-- VETO ONE COMMUNITY / voluntary public directory of Telegram channels.
-- Apply ONLY after human review and with the receipts/publications migrations.
-- Never treat channel listing or publication count as performance verification.
create table if not exists public.veto_one_community_channels (
  channel_id bigint primary key check (channel_id < -1000000000000),
  title text not null check (char_length(title) between 1 and 120),
  registered_by bigint not null check (registered_by > 0),
  listed boolean not null default false,
  verified_at timestamptz not null default clock_timestamp(),
  registered_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create or replace function public.veto_one_community_timestamp() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if TG_OP='UPDATE' then
    NEW.registered_at:=OLD.registered_at;
  else
    NEW.registered_at:=clock_timestamp();
  end if;
  NEW.verified_at:=clock_timestamp();
  NEW.updated_at:=clock_timestamp();
  return NEW;
end $$;
drop trigger if exists veto_one_community_stamp on public.veto_one_community_channels;
create trigger veto_one_community_stamp before insert or update on public.veto_one_community_channels
for each row execute function public.veto_one_community_timestamp();
alter table public.veto_one_community_channels enable row level security;
revoke all on public.veto_one_community_channels from public,anon,authenticated;
grant select,insert,update on public.veto_one_community_channels to service_role;
revoke delete,truncate on public.veto_one_community_channels from service_role;
create index if not exists veto_one_community_discovery_idx
  on public.veto_one_community_channels (registered_at desc) where listed=true;
comment on table public.veto_one_community_channels is
 'Opt-in Telegram channel directory. Presence only proves that an administrator and bot access were observed when updated. No trading performance verification.';
