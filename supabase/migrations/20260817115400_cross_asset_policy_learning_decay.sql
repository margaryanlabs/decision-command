create table if not exists veto.cross_asset_policy_learning_decay_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  prior_state text not null,
  recovery_state text not null check (recovery_state in ('RESTRICT','ADAPT','STABLE','INSUFFICIENT','CONTAMINATED')),
  participation_multiplier numeric not null check (participation_multiplier >= 0 and participation_multiplier <= 1),
  latency_penalty_multiplier numeric not null check (latency_penalty_multiplier >= 1),
  recovery_strictness_multiplier numeric not null check (recovery_strictness_multiplier >= 1),
  weighted_failure_score numeric not null check (weighted_failure_score >= 0 and weighted_failure_score <= 1),
  fresh_clean_groups integer not null check (fresh_clean_groups >= 0),
  evidence_group_count integer not null default 0,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_policy_learning_decay_latest
  on veto.cross_asset_policy_learning_decay_decisions(symbol, context_key, observed_at desc);

create or replace view veto.cross_asset_policy_learning_decay_latest as
select distinct on (symbol, context_key) *
from veto.cross_asset_policy_learning_decay_decisions
order by symbol, context_key, observed_at desc;
