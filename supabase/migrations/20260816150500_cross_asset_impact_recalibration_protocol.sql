create table if not exists veto.cross_asset_impact_recalibration_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  recalibration_state text not null check (recalibration_state in ('SHADOW_REBUILD','PROBATION','RESTORED','BLOCKED','CONTAMINATED')),
  action text not null check (action in ('SHADOW_ONLY','PROBATION_ONLY','RESTORE','HOLD','BLOCK')),
  participation_cap numeric not null check (participation_cap >= 0),
  fresh_observations integer not null check (fresh_observations >= 0),
  independent_windows integer not null check (independent_windows >= 0),
  slippage_multiplier numeric not null check (slippage_multiplier >= 1),
  impact_multiplier numeric not null check (impact_multiplier >= 1),
  holdout_passed boolean not null default false,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_impact_recalibration_latest
  on veto.cross_asset_impact_recalibration_decisions(symbol, venue, context_key, observed_at desc);

create or replace view veto.cross_asset_impact_recalibration_latest as
select distinct on (symbol, venue, context_key) *
from veto.cross_asset_impact_recalibration_decisions
order by symbol, venue, context_key, observed_at desc;
