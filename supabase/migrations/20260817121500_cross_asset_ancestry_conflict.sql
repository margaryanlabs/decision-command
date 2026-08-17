create table if not exists veto.cross_asset_ancestry_conflict_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  conflict_state text not null check (conflict_state in ('ALIGNED','WATCH','CONFLICT','CONTAMINATED','INSUFFICIENT')),
  max_pairwise_gap numeric not null check (max_pairwise_gap >= 0),
  weighted_disagreement numeric not null check (weighted_disagreement >= 0),
  confidence_multiplier numeric not null check (confidence_multiplier >= 0 and confidence_multiplier <= 1),
  borrowing_allowed boolean not null default false,
  evidence_levels jsonb not null default '[]'::jsonb,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_ancestry_conflict_latest
  on veto.cross_asset_ancestry_conflict_decisions(symbol, venue, context_key, observed_at desc);

create or replace view veto.cross_asset_ancestry_conflict_latest as
select distinct on (symbol, venue, context_key) *
from veto.cross_asset_ancestry_conflict_decisions
order by symbol, venue, context_key, observed_at desc;
