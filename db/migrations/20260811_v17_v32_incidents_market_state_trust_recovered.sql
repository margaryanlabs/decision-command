-- Recovered V17-V32 runtime incidents / market-state / trust contract.

create table if not exists veto.runtime_incidents (
  id bigserial primary key, worker_id text not null, occurred_at timestamptz not null default now(),
  severity text not null check (severity in ('INFO','WARN','CRITICAL')), event_type text not null,
  previous_status text, current_status text, detail text, metadata jsonb not null default '{}'::jsonb
);
alter table veto.runtime_incidents enable row level security;
revoke all on veto.runtime_incidents from anon, authenticated;
create index if not exists runtime_incidents_occurred_at_idx on veto.runtime_incidents (occurred_at desc);
create index if not exists runtime_incidents_worker_idx on veto.runtime_incidents (worker_id, occurred_at desc);
create or replace view public.veto_runtime_incidents_latest with (security_invoker=true) as
select id, worker_id, occurred_at, severity, event_type, previous_status, current_status, detail
from veto.runtime_incidents where occurred_at > now() - interval '24 hours' order by occurred_at desc limit 50;
grant select on public.veto_runtime_incidents_latest to anon, authenticated;

drop view if exists public.veto_runtime_incidents_latest;
create table if not exists public.veto_runtime_incidents_latest (
  id bigint primary key, worker_id text not null, occurred_at timestamptz not null, severity text not null,
  event_type text not null, previous_status text, current_status text, detail text
);
alter table public.veto_runtime_incidents_latest enable row level security;
revoke all on public.veto_runtime_incidents_latest from anon, authenticated;
grant select on public.veto_runtime_incidents_latest to anon, authenticated;
drop policy if exists "runtime incidents read only" on public.veto_runtime_incidents_latest;
create policy "runtime incidents read only" on public.veto_runtime_incidents_latest for select to anon, authenticated using (true);
create or replace function veto.sync_runtime_incident_public() returns trigger language plpgsql security definer set search_path = public, veto as $$
begin
  insert into public.veto_runtime_incidents_latest(id,worker_id,occurred_at,severity,event_type,previous_status,current_status,detail)
  values(new.id,new.worker_id,new.occurred_at,new.severity,new.event_type,new.previous_status,new.current_status,new.detail)
  on conflict(id) do update set worker_id=excluded.worker_id,occurred_at=excluded.occurred_at,severity=excluded.severity,event_type=excluded.event_type,previous_status=excluded.previous_status,current_status=excluded.current_status,detail=excluded.detail;
  delete from public.veto_runtime_incidents_latest where occurred_at < now()-interval '24 hours';
  return new;
end; $$;
revoke all on function veto.sync_runtime_incident_public() from public, anon, authenticated;
drop trigger if exists trg_sync_runtime_incident_public on veto.runtime_incidents;
create trigger trg_sync_runtime_incident_public after insert or update on veto.runtime_incidents for each row execute function veto.sync_runtime_incident_public();
insert into public.veto_runtime_incidents_latest(id,worker_id,occurred_at,severity,event_type,previous_status,current_status,detail)
select id,worker_id,occurred_at,severity,event_type,previous_status,current_status,detail from veto.runtime_incidents
where occurred_at > now()-interval '24 hours' on conflict(id) do nothing;

create table if not exists public.veto_market_state_latest (
  symbol text primary key,event_ts timestamptz not null,market_state text not null,safety_score double precision not null default 0,
  safety_verdict text not null default 'VETO',confidence double precision not null default 0,data_quality_score double precision not null default 0,
  data_quality_status text not null default 'INVALID',feed_integrity_score double precision not null default 0,
  reasons jsonb not null default '[]'::jsonb,reevaluate_when jsonb not null default '[]'::jsonb
);
alter table public.veto_market_state_latest enable row level security;
revoke all on public.veto_market_state_latest from anon, authenticated;
grant select on public.veto_market_state_latest to anon, authenticated;
drop policy if exists veto_market_state_public_read on public.veto_market_state_latest;
create policy veto_market_state_public_read on public.veto_market_state_latest for select to anon, authenticated using (true);
create or replace function veto.sync_market_state_projection() returns trigger language plpgsql security definer set search_path=public,veto as $$
begin
  if new.signal_type='market_safety' then
    insert into public.veto_market_state_latest(symbol,event_ts,market_state,safety_score,safety_verdict,confidence,data_quality_score,data_quality_status,feed_integrity_score,reasons,reevaluate_when)
    values(new.symbol,new.created_at,coalesce(new.evidence->>'market_state','NO_DATA'),coalesce(new.score,0),coalesce(new.evidence->>'verdict','VETO'),coalesce(new.confidence,0),coalesce((new.evidence#>>'{data_quality,score}')::double precision,0),coalesce(new.evidence#>>'{data_quality,status}','INVALID'),coalesce((new.evidence->>'feed_integrity_score')::double precision,0),coalesce(new.evidence->'reasons','[]'::jsonb),'[]'::jsonb)
    on conflict(symbol) do update set event_ts=excluded.event_ts,market_state=excluded.market_state,safety_score=excluded.safety_score,safety_verdict=excluded.safety_verdict,confidence=excluded.confidence,data_quality_score=excluded.data_quality_score,data_quality_status=excluded.data_quality_status,feed_integrity_score=excluded.feed_integrity_score,reasons=excluded.reasons;
  end if;
  return new;
end $$;
drop trigger if exists trg_veto_market_state_projection on veto.signal_observations;
create trigger trg_veto_market_state_projection after insert on veto.signal_observations for each row execute function veto.sync_market_state_projection();

create table if not exists public.veto_market_state_history (
  id bigserial primary key,symbol text not null,entered_at timestamptz not null,
  market_state text not null check (market_state in ('NO_DATA','VETO','WAIT','OBSERVE','READY')),previous_state text,
  safety_score double precision not null default 0,confidence double precision not null default 0,data_quality_score double precision not null default 0,
  feed_integrity_score double precision not null default 0,reasons jsonb not null default '[]'::jsonb
);
create index if not exists veto_market_state_history_symbol_entered_idx on public.veto_market_state_history(symbol, entered_at desc);
alter table public.veto_market_state_history enable row level security;
revoke all on public.veto_market_state_history from public, anon, authenticated;
grant select on public.veto_market_state_history to anon, authenticated;
drop policy if exists veto_market_state_history_public_read on public.veto_market_state_history;
create policy veto_market_state_history_public_read on public.veto_market_state_history for select to anon, authenticated using (true);
create or replace function public.sync_veto_market_state_history() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or old.market_state is distinct from new.market_state then
    insert into public.veto_market_state_history(symbol,entered_at,market_state,previous_state,safety_score,confidence,data_quality_score,feed_integrity_score,reasons)
    values(new.symbol,new.event_ts,new.market_state,case when tg_op='UPDATE' then old.market_state else null end,new.safety_score,new.confidence,new.data_quality_score,new.feed_integrity_score,coalesce(new.reasons,'[]'::jsonb));
  end if;
  return new;
end; $$;
revoke all on function public.sync_veto_market_state_history() from public, anon, authenticated;
drop trigger if exists trg_veto_market_state_history on public.veto_market_state_latest;
create trigger trg_veto_market_state_history after insert or update on public.veto_market_state_latest for each row execute function public.sync_veto_market_state_history();

alter table public.veto_market_state_latest add column if not exists time_integrity_score double precision not null default 0;
alter table public.veto_market_state_latest add column if not exists venue_health_score double precision not null default 0;
alter table public.veto_market_state_history add column if not exists time_integrity_score double precision not null default 0;
alter table public.veto_market_state_history add column if not exists venue_health_score double precision not null default 0;
create or replace function veto.sync_market_state_projection() returns trigger language plpgsql security definer set search_path = public, veto as $$
begin
  if new.signal_type='market_safety' then
    insert into public.veto_market_state_latest(symbol,event_ts,market_state,safety_score,safety_verdict,confidence,data_quality_score,data_quality_status,feed_integrity_score,time_integrity_score,venue_health_score,reasons,reevaluate_when)
    values(new.symbol,new.created_at,coalesce(new.evidence->>'market_state','NO_DATA'),coalesce(new.score,0),coalesce(new.evidence->>'verdict','VETO'),coalesce(new.confidence,0),coalesce((new.evidence#>>'{data_quality,score}')::double precision,0),coalesce(new.evidence#>>'{data_quality,status}','INVALID'),coalesce((new.evidence#>>'{trust,feed_integrity_score}')::double precision,(new.evidence->>'feed_integrity_score')::double precision,0),coalesce((new.evidence#>>'{trust,time_integrity_score}')::double precision,0),coalesce((new.evidence#>>'{trust,venue_health_score}')::double precision,0),coalesce(new.evidence->'reasons','[]'::jsonb),coalesce(new.evidence->'reevaluate_when','[]'::jsonb))
    on conflict(symbol) do update set event_ts=excluded.event_ts,market_state=excluded.market_state,safety_score=excluded.safety_score,safety_verdict=excluded.safety_verdict,confidence=excluded.confidence,data_quality_score=excluded.data_quality_score,data_quality_status=excluded.data_quality_status,feed_integrity_score=excluded.feed_integrity_score,time_integrity_score=excluded.time_integrity_score,venue_health_score=excluded.venue_health_score,reasons=excluded.reasons,reevaluate_when=excluded.reevaluate_when;
  end if;
  return new;
end; $$;
create or replace function public.sync_veto_market_state_history() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or old.market_state is distinct from new.market_state then
    insert into public.veto_market_state_history(symbol,entered_at,market_state,previous_state,safety_score,confidence,data_quality_score,feed_integrity_score,time_integrity_score,venue_health_score,reasons)
    values(new.symbol,new.event_ts,new.market_state,case when tg_op='UPDATE' then old.market_state else null end,new.safety_score,new.confidence,new.data_quality_score,new.feed_integrity_score,new.time_integrity_score,new.venue_health_score,coalesce(new.reasons,'[]'::jsonb));
  end if;
  return new;
end; $$;
revoke all on function veto.sync_market_state_projection() from public, anon, authenticated;
revoke all on function public.sync_veto_market_state_history() from public, anon, authenticated;
