create schema if not exists veto;

create table if not exists veto.cross_asset_canary_event_study_audits (
  id uuid primary key default gen_random_uuid(),
  change_id text not null,
  cohort_id text not null,
  event_time integer not null,
  incremental_edge_bps double precision not null,
  paired_windows integer not null,
  provenance_hash text not null,
  created_at timestamptz not null default now(),
  unique(change_id, cohort_id, event_time)
);

create table if not exists veto.cross_asset_canary_event_study_decisions (
  id uuid primary key default gen_random_uuid(),
  change_id text not null,
  cohort_id text not null,
  state text not null check (state in ('PASS','WATCH','FAIL','INSUFFICIENT','CONTAMINATED')),
  max_pre_effect_bps double precision not null,
  post_effect_bps double precision not null,
  placebo_share double precision not null,
  usable_points integer not null,
  decision text not null check (decision in ('ADVANCE_OK','HOLD','ROLLBACK','BLOCK')),
  allowed_cap double precision not null default 0,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_canary_event_study_change
  on veto.cross_asset_canary_event_study_decisions(change_id, created_at desc);

create or replace view veto.latest_cross_asset_canary_event_study_decisions as
select distinct on (change_id, cohort_id) *
from veto.cross_asset_canary_event_study_decisions
order by change_id, cohort_id, created_at desc;
