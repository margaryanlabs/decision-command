-- V35 Feed Incident Memory
-- Records meaningful venue-health transitions without per-tick event spam.

create table if not exists veto.venue_health_events (
  id bigint generated always as identity primary key,
  event_ts timestamptz not null default now(),
  venue text not null,
  symbol text not null,
  event_type text not null,
  from_status text,
  to_status text not null,
  score double precision not null,
  bad_streak integer not null default 0,
  good_streak integer not null default 0,
  failures bigint not null default 0,
  quarantines bigint not null default 0,
  reason text not null default '',
  constraint venue_health_event_type_check check (event_type in ('QUARANTINED','RECOVERING','RECOVERED'))
);
alter table veto.venue_health_events enable row level security;
revoke all on veto.venue_health_events from anon, authenticated;
create index if not exists idx_venue_health_events_lookup on veto.venue_health_events(symbol, venue, event_ts desc);

create table if not exists public.veto_venue_health_incidents (
  id bigint primary key,
  event_ts timestamptz not null,
  venue text not null,
  symbol text not null,
  event_type text not null,
  from_status text,
  to_status text not null,
  score double precision not null,
  reason text not null default ''
);
alter table public.veto_venue_health_incidents enable row level security;
revoke all on public.veto_venue_health_incidents from anon, authenticated;
grant select on public.veto_venue_health_incidents to anon, authenticated;
drop policy if exists veto_venue_health_incidents_read on public.veto_venue_health_incidents;
create policy veto_venue_health_incidents_read on public.veto_venue_health_incidents for select to anon, authenticated using (true);
create index if not exists idx_public_veto_venue_health_incidents_time on public.veto_venue_health_incidents(event_ts desc);

create or replace function veto.capture_venue_health_transition()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  v_event_type text;
  v_id bigint;
begin
  if tg_op='INSERT' then
    if new.status='QUARANTINED' then v_event_type:='QUARANTINED'; end if;
  else
    if old.status is distinct from new.status then
      if new.status='QUARANTINED' then v_event_type:='QUARANTINED';
      elsif old.status='QUARANTINED' and new.status='HEALTHY' then v_event_type:='RECOVERED';
      end if;
    elsif new.status='QUARANTINED' and coalesce(old.good_streak,0)=0 and coalesce(new.good_streak,0)>0 then
      v_event_type:='RECOVERING';
    end if;
  end if;

  if v_event_type is null then return new; end if;

  insert into veto.venue_health_events(
    venue,symbol,event_type,from_status,to_status,score,bad_streak,good_streak,failures,quarantines,reason
  ) values(
    new.venue,new.symbol,v_event_type,case when tg_op='UPDATE' then old.status else null end,new.status,new.score,
    new.bad_streak,new.good_streak,new.failures,new.quarantines,new.reason
  ) returning id into v_id;

  insert into public.veto_venue_health_incidents(id,event_ts,venue,symbol,event_type,from_status,to_status,score,reason)
  select id,event_ts,venue,symbol,event_type,from_status,to_status,score,reason
  from veto.venue_health_events where id=v_id;
  return new;
end $$;

drop trigger if exists trg_veto_venue_health_transition on veto.venue_health_state;
create trigger trg_veto_venue_health_transition
after insert or update on veto.venue_health_state
for each row execute function veto.capture_venue_health_transition();
