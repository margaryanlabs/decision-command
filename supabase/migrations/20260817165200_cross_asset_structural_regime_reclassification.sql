create table if not exists veto.cross_asset_structural_regime_reclassification_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  old_context_identity text not null,
  proposed_context_identity text not null,
  state text not null check (state in ('NEW_IDENTITY','LOCAL_REBUILD','COMPATIBILITY_PROBATION','BORROWING_RESTORED','BLOCKED','CONTAMINATED')),
  borrowing_allowed boolean not null default false,
  execution_multiplier numeric not null check (execution_multiplier >= 0 and execution_multiplier <= 1),
  fresh_local_observations integer not null check (fresh_local_observations >= 0),
  independent_windows integer not null check (independent_windows >= 0),
  max_local_parent_gap numeric not null check (max_local_parent_gap >= 0 and max_local_parent_gap <= 1),
  compatibility_score numeric not null check (compatibility_score >= 0 and compatibility_score <= 1),
  reclassification_provenance_hash text,
  reason text not null
);

create index if not exists idx_structural_regime_reclassification_latest
  on veto.cross_asset_structural_regime_reclassification_decisions(symbol, venue, proposed_context_identity, observed_at desc);

create or replace view veto.cross_asset_structural_regime_reclassification_latest as
select distinct on (symbol, venue, proposed_context_identity) *
from veto.cross_asset_structural_regime_reclassification_decisions
order by symbol, venue, proposed_context_identity, observed_at desc;
