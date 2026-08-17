create table if not exists veto.cross_asset_structural_heterogeneity_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  state text not null check (state in ('ALIGNED','PERSISTENT_CONFLICT','STRUCTURAL_REGIME','INSUFFICIENT','CONTAMINATED')),
  action text not null check (action in ('ALLOW_BORROWING','LOCAL_ONLY','RECLASSIFY_REQUIRED','HOLD','BLOCK')),
  borrowing_allowed boolean not null default false,
  conflict_fraction numeric not null check (conflict_fraction >= 0 and conflict_fraction <= 1),
  independent_windows integer not null check (independent_windows >= 0),
  max_gap numeric not null check (max_gap >= 0 and max_gap <= 1),
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_structural_heterogeneity_latest
  on veto.cross_asset_structural_heterogeneity_decisions(symbol, venue, context_key, observed_at desc);

create or replace view veto.cross_asset_structural_heterogeneity_latest as
select distinct on (symbol, venue, context_key) *
from veto.cross_asset_structural_heterogeneity_decisions
order by symbol, venue, context_key, observed_at desc;
