create table if not exists veto.cross_asset_venue_calibration_portability_audits (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  source_venue text not null,
  target_venue text not null,
  portability_state text not null check (portability_state in ('LOCAL_ONLY','PARTIAL_TRANSFER','LOCAL_PROBATION','BLOCKED')),
  similarity_score numeric not null check (similarity_score >= 0 and similarity_score <= 1),
  knowledge_weight numeric not null check (knowledge_weight >= 0 and knowledge_weight <= 1),
  participation_cap numeric not null check (participation_cap >= 0),
  slippage_multiplier numeric not null check (slippage_multiplier >= 1),
  impact_multiplier numeric not null check (impact_multiplier >= 1),
  target_local_observations integer not null default 0,
  target_independent_windows integer not null default 0,
  source_provenance_hash text,
  target_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_venue_calibration_portability_latest
  on veto.cross_asset_venue_calibration_portability_audits(symbol, context_key, target_venue, observed_at desc);

create or replace view veto.cross_asset_venue_calibration_portability_latest as
select distinct on (symbol, context_key, target_venue) *
from veto.cross_asset_venue_calibration_portability_audits
order by symbol, context_key, target_venue, observed_at desc;
