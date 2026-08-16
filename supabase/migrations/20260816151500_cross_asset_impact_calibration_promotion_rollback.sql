create table if not exists veto.cross_asset_impact_calibration_promotion_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  state text not null check (state in ('PROBATION','STABLE','ROLLBACK','CONTAMINATED','INSUFFICIENT')),
  action text not null check (action in ('HOLD','KEEP','ROLLBACK_TO_SHADOW','BLOCK')),
  upstream_participation_cap numeric not null check (upstream_participation_cap >= 0),
  participation_cap numeric not null check (participation_cap >= 0),
  batches integer not null check (batches >= 0),
  independent_windows integer not null check (independent_windows >= 0),
  median_slippage_ratio numeric not null,
  median_impact_ratio numeric not null,
  worst_ratio numeric not null,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_impact_calibration_promotion_latest
  on veto.cross_asset_impact_calibration_promotion_decisions(symbol, venue, context_key, observed_at desc);

create or replace view veto.cross_asset_impact_calibration_promotion_latest as
select distinct on (symbol, venue, context_key) *
from veto.cross_asset_impact_calibration_promotion_decisions
order by symbol, venue, context_key, observed_at desc;
