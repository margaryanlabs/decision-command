begin;

create schema if not exists veto;

create table if not exists veto.cross_asset_residual_distributions (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null default 'NORMAL',
  sample_size integer not null,
  p10_bps numeric not null,
  p50_bps numeric not null,
  p90_bps numeric not null,
  mean_bps numeric not null,
  continuation_probability numeric not null,
  reversal_probability numeric not null,
  expected_downside_bps numeric not null,
  confidence numeric not null,
  calculation_version text not null default 'v1',
  assessed_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_residual_distribution_latest
  on veto.cross_asset_residual_distributions (source_asset, target_asset, event_type, assessed_at desc);

create table if not exists veto.cross_asset_residual_admission_decisions (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null default 'NORMAL',
  residual_state text not null,
  execution_cost_bps numeric not null,
  net_p50_bps numeric not null,
  net_p10_bps numeric not null,
  continuation_probability numeric not null,
  reversal_probability numeric not null,
  action text not null,
  size_multiplier numeric not null,
  reason text not null,
  assessed_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_residual_admission_latest
  on veto.cross_asset_residual_admission_decisions (source_asset, target_asset, event_type, assessed_at desc);

create or replace view veto.latest_cross_asset_residual_distribution as
select distinct on (source_asset, target_asset, event_type) *
from veto.cross_asset_residual_distributions
order by source_asset, target_asset, event_type, assessed_at desc, id desc;

create or replace view veto.latest_cross_asset_residual_admission as
select distinct on (source_asset, target_asset, event_type) *
from veto.cross_asset_residual_admission_decisions
order by source_asset, target_asset, event_type, assessed_at desc, id desc;

commit;
