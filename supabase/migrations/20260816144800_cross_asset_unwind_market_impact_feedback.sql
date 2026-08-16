create table if not exists veto.cross_asset_unwind_market_impact_feedback (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  transition_state text not null,
  feedback_action text not null check (feedback_action in ('CONTINUE','REDUCE_PARTICIPATION','SWITCH_PASSIVE','HOLD','BLOCK')),
  current_participation_rate numeric not null,
  next_participation_rate numeric not null,
  slippage_ratio numeric not null,
  impact_ratio numeric not null,
  cumulative_excess_impact_bps numeric not null,
  slice_ids text[] not null default '{}',
  provenance_hashes text[] not null default '{}',
  reason text not null
);

create index if not exists idx_cross_asset_unwind_market_impact_feedback_latest
  on veto.cross_asset_unwind_market_impact_feedback(symbol, observed_at desc);

create or replace view veto.cross_asset_unwind_market_impact_feedback_latest as
select distinct on (symbol) *
from veto.cross_asset_unwind_market_impact_feedback
order by symbol, observed_at desc;
