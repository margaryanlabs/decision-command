-- V37 Venue Reliability Over Time
-- Minute-bucketed safe rollups sourced from private persistent venue health state.

create table if not exists public.veto_venue_health_rollups (
  venue text not null,
  symbol text not null,
  bucket_ts timestamptz not null,
  status text not null,
  score double precision not null,
  bad_streak integer not null default 0,
  good_streak integer not null default 0,
  primary key (venue, symbol, bucket_ts)
);
alter table public.veto_venue_health_rollups enable row level security;
revoke all on public.veto_venue_health_rollups from anon, authenticated;
grant select on public.veto_venue_health_rollups to anon, authenticated;
drop policy if exists veto_venue_health_rollups_read on public.veto_venue_health_rollups;
create policy veto_venue_health_rollups_read on public.veto_venue_health_rollups for select to anon, authenticated using (true);
create index if not exists idx_veto_venue_health_rollups_time on public.veto_venue_health_rollups(bucket_ts desc, venue, symbol);

create or replace function veto.sync_venue_health_rollup()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_venue_health_rollups(venue,symbol,bucket_ts,status,score,bad_streak,good_streak)
  values(new.venue,new.symbol,date_trunc('minute',new.updated_at),new.status,new.score,new.bad_streak,new.good_streak)
  on conflict(venue,symbol,bucket_ts) do update set
    status=excluded.status,
    score=excluded.score,
    bad_streak=excluded.bad_streak,
    good_streak=excluded.good_streak;
  return new;
end $$;

drop trigger if exists trg_veto_sync_venue_health_rollup on veto.venue_health_state;
create trigger trg_veto_sync_venue_health_rollup
after insert or update on veto.venue_health_state
for each row execute function veto.sync_venue_health_rollup();

insert into public.veto_venue_health_rollups(venue,symbol,bucket_ts,status,score,bad_streak,good_streak)
select venue,symbol,date_trunc('minute',updated_at),status,score,bad_streak,good_streak from veto.venue_health_state
on conflict(venue,symbol,bucket_ts) do update set status=excluded.status,score=excluded.score,bad_streak=excluded.bad_streak,good_streak=excluded.good_streak;
