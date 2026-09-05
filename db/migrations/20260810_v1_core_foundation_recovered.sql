-- Recovered from the production VETO schema contract that existed before V33.
-- Source was validated against the live pre-V33 backend before Supabase Pro rollout.

create extension if not exists pgcrypto;
create schema if not exists veto;

create table if not exists veto.market_events (
  id bigint generated always as identity primary key,
  venue text not null,
  symbol text not null,
  event_type text not null check (event_type = any (array['trade'::text,'quote'::text,'ticker'::text,'funding'::text,'open_interest'::text,'liquidation'::text,'mark'::text])),
  event_ts timestamptz not null,
  received_ts timestamptz not null default now(),
  price double precision,
  size double precision,
  side text check ((side = any (array['buy'::text,'sell'::text])) or side is null),
  value_usd double precision,
  payload jsonb not null default '{}'::jsonb
);

create table if not exists veto.orderbook_snapshots (
  id bigint generated always as identity primary key,
  venue text not null,
  symbol text not null,
  event_ts timestamptz not null,
  received_ts timestamptz not null default now(),
  best_bid double precision,
  best_ask double precision,
  bid_depth_usd_10bps double precision,
  ask_depth_usd_10bps double precision,
  bid_depth_usd_25bps double precision,
  ask_depth_usd_25bps double precision,
  imbalance_10bps double precision,
  imbalance_25bps double precision,
  spread_bps double precision,
  microprice double precision,
  levels jsonb not null default '{}'::jsonb
);

create table if not exists veto.liquidation_events (
  id bigint generated always as identity primary key,
  venue text not null,
  symbol text not null,
  event_ts timestamptz not null,
  side text not null check (side = any (array['long'::text,'short'::text])),
  price double precision,
  size double precision,
  notional_usd double precision,
  payload jsonb not null default '{}'::jsonb
);

create table if not exists veto.feature_snapshots (
  id bigint generated always as identity primary key,
  symbol text not null,
  horizon text not null,
  event_ts timestamptz not null,
  source_venues text[] not null default '{}'::text[],
  mid_price double precision,
  return_bps double precision,
  realized_vol_bps double precision,
  spread_bps double precision,
  depth_imbalance double precision,
  order_flow_imbalance double precision,
  cvd_usd double precision,
  microprice_edge_bps double precision,
  quote_churn_z double precision,
  liquidity_vacuum_z double precision,
  liquidation_pressure_z double precision,
  oi_change_pct double precision,
  oi_shock_z double precision,
  funding_z double precision,
  crowding_score double precision,
  venue_dislocation_bps double precision,
  volatility_shock_z double precision,
  market_integrity_score double precision,
  features jsonb not null default '{}'::jsonb
);

create table if not exists veto.market_safety_scores (
  id bigint generated always as identity primary key,
  symbol text not null,
  event_ts timestamptz not null,
  safety_score double precision not null check (safety_score >= 0 and safety_score <= 100),
  integrity_risk double precision not null check (integrity_risk >= 0 and integrity_risk <= 100),
  liquidity_risk double precision not null check (liquidity_risk >= 0 and liquidity_risk <= 100),
  crowding_risk double precision not null check (crowding_risk >= 0 and crowding_risk <= 100),
  liquidation_risk double precision not null check (liquidation_risk >= 0 and liquidation_risk <= 100),
  volatility_risk double precision not null check (volatility_risk >= 0 and volatility_risk <= 100),
  flow_risk double precision not null check (flow_risk >= 0 and flow_risk <= 100),
  venue_risk double precision not null check (venue_risk >= 0 and venue_risk <= 100),
  verdict text not null check (verdict = any (array['CLEAN'::text,'CAUTION'::text,'HIGH_RISK'::text,'VETO'::text])),
  reasons jsonb not null default '[]'::jsonb,
  reevaluate_when jsonb not null default '[]'::jsonb,
  model_version text not null
);

create table if not exists veto.signal_observations (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  created_at timestamptz not null default now(),
  signal_type text not null,
  direction text check ((direction = any (array['long'::text,'short'::text,'neutral'::text])) or direction is null),
  score double precision not null check (score >= 0 and score <= 100),
  action text not null check (action = any (array['WAIT'::text,'SKIP'::text,'REDUCE_SIZE'::text,'LOWER_LEVERAGE'::text,'LIMIT_PREFERRED'::text,'DO_NOT_CHASE'::text,'EXECUTION_ACCEPTABLE'::text,'WATCH'::text,'WAIT_OR_REDUCE'::text,'SETUP_OBSERVABLE'::text])),
  confidence double precision not null check (confidence >= 0 and confidence <= 1),
  evidence jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  model_version text not null
);

create table if not exists veto.model_versions (
  version text primary key,
  created_at timestamptz not null default now(),
  status text not null check (status = any (array['research'::text,'shadow'::text,'active'::text,'retired'::text])),
  feature_schema_version text not null,
  params jsonb not null default '{}'::jsonb,
  notes text
);

create table if not exists veto.backtest_runs (
  id uuid primary key default gen_random_uuid(),
  model_version text not null references veto.model_versions(version),
  created_at timestamptz not null default now(),
  symbol_universe text[] not null default '{}'::text[],
  start_ts timestamptz not null,
  end_ts timestamptz not null,
  metrics jsonb not null default '{}'::jsonb,
  config jsonb not null default '{}'::jsonb,
  status text not null check (status = any (array['queued'::text,'running'::text,'completed'::text,'failed'::text]))
);

create table if not exists veto.ingestion_cursors (
  venue text not null,
  stream text not null,
  symbol text not null,
  cursor jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (venue,stream,symbol)
);

create unique index if not exists feature_snapshots_unique_idx on veto.feature_snapshots(symbol,horizon,event_ts);
create index if not exists feature_snapshots_event_ts_idx on veto.feature_snapshots(event_ts desc);
create index if not exists feature_snapshots_symbol_ts_idx on veto.feature_snapshots(symbol,event_ts desc);
create index if not exists market_events_symbol_ts_idx on veto.market_events(symbol,event_ts desc);
create index if not exists market_events_venue_symbol_ts_idx on veto.market_events(venue,symbol,event_ts desc);
create index if not exists market_events_ts_brin on veto.market_events using brin(event_ts);
create index if not exists market_events_received_ts_idx on veto.market_events(received_ts desc);
create index if not exists orderbook_symbol_ts_idx on veto.orderbook_snapshots(symbol,event_ts desc);
create index if not exists orderbook_ts_brin on veto.orderbook_snapshots using brin(event_ts);
create index if not exists orderbook_snapshots_received_ts_idx on veto.orderbook_snapshots(received_ts desc);
create index if not exists liquidations_symbol_ts_idx on veto.liquidation_events(symbol,event_ts desc);
create index if not exists liquidations_ts_brin on veto.liquidation_events using brin(event_ts);
create index if not exists market_safety_symbol_ts_idx on veto.market_safety_scores(symbol,event_ts desc);
create index if not exists signal_observations_symbol_ts_idx on veto.signal_observations(symbol,created_at desc);
create index if not exists backtest_runs_model_version_idx on veto.backtest_runs(model_version);

create table if not exists public.veto_market_safety_latest (
  symbol text primary key,
  event_ts timestamptz not null,
  safety_score double precision not null check (safety_score >= 0 and safety_score <= 100),
  verdict text not null check (verdict = any (array['CLEAN'::text,'CAUTION'::text,'HIGH_RISK'::text,'VETO'::text])),
  integrity_risk double precision not null,
  liquidity_risk double precision not null,
  crowding_risk double precision not null,
  liquidation_risk double precision not null,
  volatility_risk double precision not null,
  flow_risk double precision not null,
  venue_risk double precision not null,
  reasons jsonb not null default '[]'::jsonb,
  reevaluate_when jsonb not null default '[]'::jsonb,
  model_version text not null
);

alter table veto.market_events enable row level security;
alter table veto.orderbook_snapshots enable row level security;
alter table veto.liquidation_events enable row level security;
alter table veto.feature_snapshots enable row level security;
alter table veto.market_safety_scores enable row level security;
alter table veto.signal_observations enable row level security;
alter table veto.model_versions enable row level security;
alter table veto.backtest_runs enable row level security;
alter table veto.ingestion_cursors enable row level security;
alter table public.veto_market_safety_latest enable row level security;

revoke all on schema veto from anon, authenticated;
revoke all on all tables in schema veto from anon, authenticated;
revoke all on public.veto_market_safety_latest from anon, authenticated;
grant select on public.veto_market_safety_latest to anon, authenticated;
drop policy if exists "Public read market safety" on public.veto_market_safety_latest;
create policy "Public read market safety" on public.veto_market_safety_latest for select to anon, authenticated using (true);
