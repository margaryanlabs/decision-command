create schema if not exists veto;

create table if not exists veto.cross_asset_conditional_residual_distributions (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  volatility_bucket text not null,
  liquidity_bucket text not null,
  session_bucket text not null,
  impulse_bucket text not null,
  selected_scope text not null,
  exact_sample_size integer not null,
  selected_sample_size integer not null,
  backoff_depth integer not null,
  confidence_penalty numeric not null,
  p10_bps numeric not null,
  p50_bps numeric not null,
  p90_bps numeric not null,
  mean_bps numeric not null,
  continuation_probability numeric not null,
  reversal_probability numeric not null,
  expected_downside_bps numeric not null,
  confidence numeric not null,
  calculation_version text not null default 'conditional-residual-v1'
);

create index if not exists idx_cross_asset_conditional_residual_lookup
  on veto.cross_asset_conditional_residual_distributions (
    source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket,
    session_bucket, impulse_bucket, created_at desc
  );

create or replace view veto.latest_cross_asset_conditional_residual_distribution as
select distinct on (
  source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket,
  session_bucket, impulse_bucket
) *
from veto.cross_asset_conditional_residual_distributions
order by source_asset, target_asset, event_type, volatility_bucket, liquidity_bucket,
  session_bucket, impulse_bucket, created_at desc;
