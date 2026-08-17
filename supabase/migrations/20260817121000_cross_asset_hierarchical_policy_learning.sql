create table if not exists veto.cross_asset_hierarchical_policy_learning_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  local_context_key text not null,
  parent_context_key text not null,
  state text not null check (state in ('LOCAL_ONLY','PRIOR_ONLY','BORROWED_RESTRICTED','LOCAL_PROBATION','CONTAMINATED')),
  local_count integer not null check (local_count >= 0),
  parent_count integer not null check (parent_count >= 0),
  borrowed_weight numeric not null check (borrowed_weight >= 0 and borrowed_weight <= 0.5),
  blended_adverse_rate numeric not null check (blended_adverse_rate >= 0 and blended_adverse_rate <= 1),
  participation_multiplier numeric not null check (participation_multiplier >= 0 and participation_multiplier <= 1),
  local_provenance_hash text,
  parent_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_hierarchical_policy_learning_latest
  on veto.cross_asset_hierarchical_policy_learning_decisions(local_context_key, observed_at desc);

create or replace view veto.cross_asset_hierarchical_policy_learning_latest as
select distinct on (local_context_key) *
from veto.cross_asset_hierarchical_policy_learning_decisions
order by local_context_key, observed_at desc;
