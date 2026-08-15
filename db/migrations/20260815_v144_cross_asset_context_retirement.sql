create table if not exists veto.cross_asset_context_retirements (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  volatility_bucket text not null,
  liquidity_bucket text not null,
  session_bucket text not null,
  impulse_bucket text not null,
  state text not null check (state in ('ACTIVE','RETIRE_CANDIDATE','RETIRED','RESEARCH_ONLY','REBORN_SHADOW')),
  tombstoned boolean not null default false,
  retired_lineage_id text,
  candidate_lineage_id text,
  relapse_count integer not null default 0,
  recovery_failure_count integer not null default 0,
  fresh_research_samples integer not null default 0,
  independent_holdout_windows integer not null default 0,
  posterior_alive numeric,
  holdout_passed boolean not null default false,
  research_approved boolean not null default false,
  size_multiplier numeric not null default 0,
  reason text not null,
  calculation_version text not null default 'v144',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_context_retirements_slice
  on veto.cross_asset_context_retirements (
    source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket, created_at desc
  );

create unique index if not exists uq_cross_asset_context_retired_lineage
  on veto.cross_asset_context_retirements (
    source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket, retired_lineage_id
  )
  where state = 'RETIRED' and retired_lineage_id is not null;

create or replace view veto.latest_cross_asset_context_retirement as
select distinct on (
  source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket
)
  *
from veto.cross_asset_context_retirements
order by
  source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket, created_at desc, id desc;
