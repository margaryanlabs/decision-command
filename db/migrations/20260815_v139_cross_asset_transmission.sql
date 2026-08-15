create schema if not exists veto;

create table if not exists veto.cross_asset_transmission_profiles (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null,
  source_asset text not null,
  target_asset text not null,
  expected_beta numeric not null,
  expected_lag_steps numeric not null,
  lag_tolerance_steps numeric not null,
  amplitude_tolerance numeric not null,
  sample_size integer not null,
  confidence numeric not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_asset_transmission_profile_idx
  on veto.cross_asset_transmission_profiles(event_type, source_asset, target_asset, observed_at desc);

create table if not exists veto.cross_asset_transmission_assessments (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null,
  source_asset text not null,
  target_asset text not null,
  state text not null check (state in ('EARLY','IN_WINDOW','LATE','ALREADY_PRICED','INSUFFICIENT')),
  expected_target_bps numeric not null,
  realized_target_bps numeric not null,
  completion_ratio numeric not null,
  expected_lag_steps numeric not null,
  elapsed_steps numeric not null,
  remaining_lag_steps numeric not null,
  size_multiplier numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_asset_transmission_assessment_idx
  on veto.cross_asset_transmission_assessments(event_type, source_asset, target_asset, observed_at desc);

create view veto.latest_cross_asset_transmission_profile as
select distinct on (event_type, source_asset, target_asset) *
from veto.cross_asset_transmission_profiles
order by event_type, source_asset, target_asset, observed_at desc;

create view veto.latest_cross_asset_transmission_assessment as
select distinct on (event_type, source_asset, target_asset) *
from veto.cross_asset_transmission_assessments
order by event_type, source_asset, target_asset, observed_at desc;
