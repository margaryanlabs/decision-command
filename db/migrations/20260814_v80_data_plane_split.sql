-- V80: split the operational control plane from high-frequency market history.
--
-- Supabase/Postgres keeps identities, policy, decisions, research outputs and
-- bounded hot projections. Raw trades, liquidations and order books belong in
-- the configured analytical raw store and are no longer inserted into Postgres.
-- This migration does not delete legacy raw rows; recovery and archival require
-- an explicit operator-controlled maintenance window.

create table if not exists veto.ingestion_checkpoints (
  venue text not null,
  symbol text not null,
  feed text not null,
  observed_at timestamptz not null,
  received_at timestamptz not null default now(),
  events_observed bigint not null default 0 check (events_observed >= 0),
  raw_store_mode text not null check (raw_store_mode in ('none', 'clickhouse')),
  primary key (venue, symbol, feed)
);

create index if not exists ingestion_checkpoints_received_idx
  on veto.ingestion_checkpoints (received_at desc);

alter table veto.ingestion_checkpoints enable row level security;
revoke all on veto.ingestion_checkpoints from public, anon, authenticated;

do $policy$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant select, insert, update on veto.ingestion_checkpoints to veto_intelligence_runtime;
    drop policy if exists veto_intelligence_runtime_access on veto.ingestion_checkpoints;
    create policy veto_intelligence_runtime_access
      on veto.ingestion_checkpoints
      for all to veto_intelligence_runtime
      using (true)
      with check (true);
  end if;
end
$policy$;

create table if not exists public.veto_data_plane_latest (
  component text primary key,
  venue text not null,
  symbol text not null,
  feed text not null,
  status text not null check (status in ('OBSERVED', 'STALE', 'UNOBSERVED')),
  observed_at timestamptz not null,
  received_at timestamptz not null,
  events_observed bigint not null default 0,
  raw_store_mode text not null
);

alter table public.veto_data_plane_latest enable row level security;
revoke all on public.veto_data_plane_latest from public, anon, authenticated;
grant select on public.veto_data_plane_latest to anon, authenticated;
drop policy if exists veto_data_plane_read on public.veto_data_plane_latest;
create policy veto_data_plane_read
  on public.veto_data_plane_latest
  for select to anon, authenticated
  using (true);

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant select, insert, update on public.veto_data_plane_latest to veto_intelligence_runtime;
    drop policy if exists veto_intelligence_runtime_access on public.veto_data_plane_latest;
    create policy veto_intelligence_runtime_access
      on public.veto_data_plane_latest
      for all to veto_intelligence_runtime
      using (true)
      with check (true);
  end if;
end
$grant_runtime$;

create or replace function veto.sync_data_plane_readmodel()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, veto
as $$
begin
  insert into public.veto_data_plane_latest(
    component, venue, symbol, feed, status, observed_at, received_at,
    events_observed, raw_store_mode
  ) values (
    new.venue || ':' || new.symbol || ':' || new.feed,
    new.venue,
    new.symbol,
    new.feed,
    'OBSERVED',
    new.observed_at,
    new.received_at,
    new.events_observed,
    new.raw_store_mode
  )
  on conflict(component) do update set
    status = 'OBSERVED',
    observed_at = excluded.observed_at,
    received_at = excluded.received_at,
    events_observed = excluded.events_observed,
    raw_store_mode = excluded.raw_store_mode;
  return new;
end
$$;

revoke all on function veto.sync_data_plane_readmodel() from public, anon, authenticated;
drop trigger if exists trg_veto_data_plane_readmodel on veto.ingestion_checkpoints;
create trigger trg_veto_data_plane_readmodel
after insert or update on veto.ingestion_checkpoints
for each row execute function veto.sync_data_plane_readmodel();

create or replace function veto.enforce_hot_projection_retention()
returns void
language plpgsql
security definer
set search_path = pg_catalog, veto
as $$
begin
  -- Five-second derived prices are retained only for short-horizon outcome
  -- reconciliation. Long-horizon raw research belongs in ClickHouse.
  delete from veto.feature_snapshots
  where event_ts < now() - interval '7 days';

  -- Safety history is a derived audit trail, not tick data.
  delete from veto.market_safety_scores
  where event_ts < now() - interval '30 days';
end
$$;

revoke all on function veto.enforce_hot_projection_retention() from public, anon, authenticated;
do $grant_retention$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant execute on function veto.enforce_hot_projection_retention()
      to veto_intelligence_runtime;
  end if;
end
$grant_retention$;
