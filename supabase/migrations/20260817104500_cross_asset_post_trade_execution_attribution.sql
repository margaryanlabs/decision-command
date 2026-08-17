create table if not exists veto.cross_asset_post_trade_execution_attributions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  symbol text not null,
  attribution_state text not null check (attribution_state in ('ATTRIBUTED','PARTIAL','CONTAMINATED','BLOCKED')),
  total_notional numeric not null check (total_notional >= 0),
  weighted_spread_bps numeric not null,
  weighted_fee_bps numeric not null,
  weighted_slippage_bps numeric not null,
  weighted_impact_bps numeric not null,
  weighted_latency_bps numeric not null,
  weighted_routing_effect_bps numeric not null,
  weighted_recovery_bps numeric not null,
  total_execution_cost_bps numeric not null,
  total_realized_pnl numeric not null,
  dominant_cost_driver text not null,
  closure_hash text,
  provenance_hash text,
  reason text not null
);

create unique index if not exists idx_cross_asset_post_trade_execution_attribution_group
  on veto.cross_asset_post_trade_execution_attributions(execution_group_id);

create or replace view veto.cross_asset_post_trade_execution_attribution_latest as
select distinct on (execution_group_id) *
from veto.cross_asset_post_trade_execution_attributions
order by execution_group_id, observed_at desc;
