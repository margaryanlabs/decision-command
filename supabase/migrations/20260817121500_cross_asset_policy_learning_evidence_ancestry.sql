create table if not exists veto.cross_asset_policy_learning_ancestry_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  state text not null check (state in ('LOCAL_ONLY','ANCESTRY_PROBATION','ADAPT','RESTRICT','INSUFFICIENT','CONTAMINATED')),
  participation_multiplier numeric not null check (participation_multiplier >= 0 and participation_multiplier <= 1),
  local_groups integer not null default 0,
  local_adverse_rate numeric not null default 0,
  effective_adverse_rate numeric not null default 0,
  borrowed_weight numeric not null default 0,
  ancestry_depth_used integer not null default 0,
  ancestry_nodes jsonb not null default '[]'::jsonb,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_policy_learning_ancestry_latest
  on veto.cross_asset_policy_learning_ancestry_decisions(symbol, venue, context_key, observed_at desc);

create or replace view veto.cross_asset_policy_learning_ancestry_latest as
select distinct on (symbol, venue, context_key) *
from veto.cross_asset_policy_learning_ancestry_decisions
order by symbol, venue, context_key, observed_at desc;
