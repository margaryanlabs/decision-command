create schema if not exists veto;

create table if not exists veto.cross_asset_propagation_assessments (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null,
  state text not null check (state in ('CLEAR','WATCH','FRAGMENTED','INSUFFICIENT')),
  shock_origin text not null check (shock_origin in ('MACRO','CRYPTO_NATIVE','MIXED','UNKNOWN')),
  origin_asset text,
  origin_score numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create table if not exists veto.cross_asset_propagation_edges (
  id bigserial primary key,
  assessment_id bigint not null references veto.cross_asset_propagation_assessments(id) on delete cascade,
  source_asset text not null,
  target_asset text not null,
  lag_steps integer not null,
  forward_correlation numeric not null,
  reverse_correlation numeric not null,
  strength numeric not null,
  confidence numeric not null
);

create table if not exists veto.cross_asset_admission_decisions (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  assessment_id bigint references veto.cross_asset_propagation_assessments(id),
  target_asset text not null,
  trade_side text not null check (trade_side in ('LONG','SHORT')),
  action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
  size_multiplier numeric not null,
  reason text not null
);

create index if not exists cross_asset_propagation_time_idx
  on veto.cross_asset_propagation_assessments(observed_at desc, event_type);
create index if not exists cross_asset_edges_assessment_idx
  on veto.cross_asset_propagation_edges(assessment_id);

create view veto.latest_cross_asset_propagation as
select distinct on (event_type)
  *
from veto.cross_asset_propagation_assessments
order by event_type, observed_at desc;
