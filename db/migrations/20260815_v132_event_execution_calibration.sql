create schema if not exists veto;

create table if not exists veto.event_execution_calibrations (
  id bigserial primary key,
  event_type text not null,
  decision text not null check (decision in ('INSUFFICIENT','TIGHTEN','HOLD','EASE_CANDIDATE')),
  sample_n integer not null check (sample_n >= 0),
  cost_multiplier_adjustment numeric not null,
  fill_haircut_adjustment numeric not null,
  gap_buffer_bps numeric not null,
  cost_underprediction_rate numeric not null,
  fill_overprediction_rate numeric not null,
  holdout_easing_approved boolean not null default false,
  calculation_version text not null default 'event-execution-calibration-v1',
  created_at timestamptz not null default now()
);

create index if not exists idx_event_execution_calibrations_latest
  on veto.event_execution_calibrations (event_type, created_at desc);

create or replace view veto.latest_event_execution_calibration as
select distinct on (event_type)
  event_type,
  decision,
  sample_n,
  cost_multiplier_adjustment,
  fill_haircut_adjustment,
  gap_buffer_bps,
  cost_underprediction_rate,
  fill_overprediction_rate,
  holdout_easing_approved,
  calculation_version,
  created_at
from veto.event_execution_calibrations
order by event_type, created_at desc;
