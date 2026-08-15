create table if not exists veto.cross_asset_slice_reliability_assessments (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  volatility_bucket text not null,
  liquidity_bucket text not null,
  session_bucket text not null,
  impulse_bucket text not null,
  state text not null,
  baseline_sample_size integer not null,
  recent_sample_size integer not null,
  p50_retention numeric not null,
  continuation_delta numeric not null,
  reversal_delta numeric not null,
  confidence_retention numeric not null,
  size_multiplier numeric not null,
  reason text not null,
  calculation_version text not null default 'v145'
);

create index if not exists idx_cross_asset_slice_reliability_lookup
  on veto.cross_asset_slice_reliability_assessments
  (source_asset, target_asset, event_type, created_at desc);

create or replace view veto.latest_cross_asset_slice_reliability as
select distinct on (source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket)
  *
from veto.cross_asset_slice_reliability_assessments
order by source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket, session_bucket, impulse_bucket, created_at desc, id desc;
