-- V36 Venue Reliability Matrix
-- Narrow public projection of private venue health state.

create table if not exists public.veto_venue_health_latest (
  venue text not null,
  symbol text not null,
  updated_at timestamptz not null,
  status text not null,
  score double precision not null,
  bad_streak integer not null default 0,
  good_streak integer not null default 0,
  failures bigint not null default 0,
  quarantines bigint not null default 0,
  reason text not null default '',
  primary key (venue, symbol)
);
alter table public.veto_venue_health_latest enable row level security;
revoke all on public.veto_venue_health_latest from anon, authenticated;
grant select on public.veto_venue_health_latest to anon, authenticated;
drop policy if exists veto_venue_health_latest_read on public.veto_venue_health_latest;
create policy veto_venue_health_latest_read on public.veto_venue_health_latest for select to anon, authenticated using (true);

create or replace function veto.sync_venue_health_latest()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_venue_health_latest(
    venue,symbol,updated_at,status,score,bad_streak,good_streak,failures,quarantines,reason
  ) values(
    new.venue,new.symbol,new.updated_at,new.status,new.score,new.bad_streak,new.good_streak,new.failures,new.quarantines,new.reason
  ) on conflict(venue,symbol) do update set
    updated_at=excluded.updated_at,status=excluded.status,score=excluded.score,bad_streak=excluded.bad_streak,
    good_streak=excluded.good_streak,failures=excluded.failures,quarantines=excluded.quarantines,reason=excluded.reason;
  return new;
end $$;

drop trigger if exists trg_veto_sync_venue_health_latest on veto.venue_health_state;
create trigger trg_veto_sync_venue_health_latest
after insert or update on veto.venue_health_state
for each row execute function veto.sync_venue_health_latest();

insert into public.veto_venue_health_latest(venue,symbol,updated_at,status,score,bad_streak,good_streak,failures,quarantines,reason)
select venue,symbol,updated_at,status,score,bad_streak,good_streak,failures,quarantines,reason
from veto.venue_health_state
on conflict(venue,symbol) do update set
updated_at=excluded.updated_at,status=excluded.status,score=excluded.score,bad_streak=excluded.bad_streak,
good_streak=excluded.good_streak,failures=excluded.failures,quarantines=excluded.quarantines,reason=excluded.reason;
