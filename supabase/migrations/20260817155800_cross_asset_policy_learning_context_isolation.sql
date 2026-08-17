create table if not exists veto.cross_asset_policy_learning_context_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  regime text not null,
  liquidity text not null,
  session text not null,
  learning_state text not null check (learning_state in ('STABLE','ADAPT','RESTRICT','INSUFFICIENT','CONTAMINATED')),
  matching_groups integer not null check (matching_groups >= 0),
  adverse_groups integer not null check (adverse_groups >= 0),
  participation_multiplier numeric not null check (participation_multiplier >= 0 and participation_multiplier <= 1),
  recovery_strictness_multiplier numeric not null check (recovery_strictness_multiplier >= 1),
  context_provenance_hash text,
  reason text not null
);

create unique index if not exists uq_cross_asset_policy_learning_context_identity
  on veto.cross_asset_policy_learning_context_decisions(id, symbol, venue, regime, liquidity, session);

create index if not exists idx_cross_asset_policy_learning_context_latest
  on veto.cross_asset_policy_learning_context_decisions(symbol, venue, regime, liquidity, session, observed_at desc);

create or replace view veto.cross_asset_policy_learning_context_latest as
select distinct on (symbol, venue, regime, liquidity, session) *
from veto.cross_asset_policy_learning_context_decisions
order by symbol, venue, regime, liquidity, session, observed_at desc;
