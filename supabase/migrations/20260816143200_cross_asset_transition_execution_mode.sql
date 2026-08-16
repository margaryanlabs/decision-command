create table if not exists veto.cross_asset_transition_execution_mode_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  transition_state text not null check (transition_state in ('STABLE','BOUNDARY','UNSTABLE','CONTAMINATED')),
  execution_mode text not null check (execution_mode in ('NORMAL','DEFENSIVE','WAIT','BLOCK')),
  entry_style text not null check (entry_style in ('NORMAL','PASSIVE_ONLY','NONE')),
  upstream_allocation numeric not null check (upstream_allocation >= 0),
  allocation_cap numeric not null check (allocation_cap >= 0),
  min_net_edge_bps numeric not null,
  max_holding_minutes integer,
  leverage_expansion_allowed boolean not null default false,
  classifier_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_transition_execution_mode_latest
  on veto.cross_asset_transition_execution_mode_decisions(symbol, context_key, observed_at desc);

create or replace view veto.cross_asset_transition_execution_mode_latest as
select distinct on (symbol, context_key) *
from veto.cross_asset_transition_execution_mode_decisions
order by symbol, context_key, observed_at desc;
