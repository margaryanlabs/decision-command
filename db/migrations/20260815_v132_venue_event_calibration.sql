create schema if not exists veto;

create table if not exists veto.venue_event_execution_calibrations (
  id bigserial primary key,
  event_type text not null,
  venue text not null,
  symbol text not null,
  liquidity_bucket text not null,
  decision text not null,
  sample_n integer not null,
  cost_multiplier_adjustment numeric not null,
  fill_haircut_adjustment numeric not null,
  gap_buffer_bps numeric not null,
  cost_underprediction_rate numeric not null,
  fill_overprediction_rate numeric not null,
  holdout_easing_approved boolean not null default false,
  reason text not null,
  calculation_version text not null default 'v1',
  created_at timestamptz not null default now()
);

create index if not exists idx_venue_event_calibration_lookup
  on veto.venue_event_execution_calibrations(event_type, venue, symbol, liquidity_bucket, created_at desc);

create table if not exists veto.event_venue_route_decisions (
  id bigserial primary key,
  event_type text not null,
  symbol text not null,
  selected_venue text,
  action text not null,
  stressed_net_edge_bps numeric not null,
  size_multiplier numeric not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create or replace view veto.latest_venue_event_execution_calibration as
select distinct on (event_type, venue, symbol, liquidity_bucket) *
from veto.venue_event_execution_calibrations
order by event_type, venue, symbol, liquidity_bucket, created_at desc;
