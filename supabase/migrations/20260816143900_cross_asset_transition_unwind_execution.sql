create table if not exists veto.cross_asset_transition_unwind_execution_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  transition_state text not null,
  requested_reduction_usd numeric not null check (requested_reduction_usd >= 0),
  planned_reduction_usd numeric not null check (planned_reduction_usd >= 0),
  remaining_reduction_usd numeric not null check (remaining_reduction_usd >= 0),
  participation_cap numeric not null check (participation_cap >= 0),
  slice_style text not null,
  slice_count integer not null default 0,
  liquidity_snapshot_id text,
  liquidity_provenance_hash text,
  reobservation_state text,
  allow_next_batch boolean not null default false,
  reason text not null
);

create index if not exists idx_cross_asset_transition_unwind_execution_latest
  on veto.cross_asset_transition_unwind_execution_decisions(symbol, observed_at desc);

create or replace view veto.cross_asset_transition_unwind_execution_latest as
select distinct on (symbol) *
from veto.cross_asset_transition_unwind_execution_decisions
order by symbol, observed_at desc;
