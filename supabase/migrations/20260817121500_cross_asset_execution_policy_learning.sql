create table if not exists veto.cross_asset_execution_policy_learning_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  venue text,
  learning_state text not null check (learning_state in ('STABLE','ADAPT','RESTRICT','BLOCKED','INSUFFICIENT')),
  dominant_driver text,
  supporting_groups integer not null default 0 check (supporting_groups >= 0),
  participation_multiplier numeric not null check (participation_multiplier >= 0 and participation_multiplier <= 1),
  venue_latency_penalty_bps numeric not null default 0 check (venue_latency_penalty_bps >= 0),
  recovery_strictness_multiplier numeric not null default 1 check (recovery_strictness_multiplier >= 1),
  routing_diversification_required boolean not null default false,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_execution_policy_learning_latest
  on veto.cross_asset_execution_policy_learning_decisions(symbol, context_key, venue, observed_at desc);

create or replace view veto.cross_asset_execution_policy_learning_latest as
select distinct on (symbol, context_key, venue) *
from veto.cross_asset_execution_policy_learning_decisions
order by symbol, context_key, venue, observed_at desc;
