create table if not exists veto.cross_asset_conditional_residual_admission_decisions (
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
  upstream_action text not null,
  upstream_size_multiplier numeric not null,
  final_action text not null,
  final_size_multiplier numeric not null,
  backoff_cap numeric not null,
  reason text not null,
  calculation_version text not null default 'v143'
);

create index if not exists idx_cross_asset_conditional_admission_lookup
  on veto.cross_asset_conditional_residual_admission_decisions
  (source_asset, target_asset, event_type, created_at desc);

create or replace view veto.latest_cross_asset_conditional_residual_admission as
select distinct on (source_asset, target_asset, event_type)
  *
from veto.cross_asset_conditional_residual_admission_decisions
order by source_asset, target_asset, event_type, created_at desc, id desc;
