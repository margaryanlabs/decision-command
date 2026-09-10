create table if not exists veto.calibration_outcome_facts (
  signal_id uuid not null,
  horizon text not null,
  observed_at timestamptz not null,
  model_version text not null,
  action text not null,
  direction text not null,
  regime text not null default 'UNKNOWN',
  abs_move_bps double precision,
  directional_edge_bps double precision,
  direction_correct boolean,
  order_flow_imbalance double precision,
  microprice_edge_bps double precision,
  depth_imbalance double precision,
  cvd_price_divergence double precision,
  venue_dislocation_bps double precision,
  funding_z double precision,
  oi_shock_z double precision,
  liquidity_vacuum_z double precision,
  quote_churn_z double precision,
  volatility_shock_z double precision,
  source_signal_created_at timestamptz not null,
  materialized_at timestamptz not null default now(),
  constraint calibration_outcome_facts_pkey primary key (signal_id, horizon),
  constraint calibration_outcome_facts_direction_ck
    check (direction in ('long','short','neutral')),
  constraint calibration_outcome_facts_horizon_ck
    check (horizon in ('5s','30s','5m','30m'))
);

create index if not exists calibration_outcome_facts_model_observed_idx
  on veto.calibration_outcome_facts(model_version, observed_at desc);

create index if not exists calibration_outcome_facts_model_group_idx
  on veto.calibration_outcome_facts(model_version, action, direction, horizon);

revoke all on veto.calibration_outcome_facts from public, anon, authenticated;
grant select, insert, update, delete on veto.calibration_outcome_facts to veto_intelligence_runtime;
grant select, insert, update, delete on veto.calibration_outcome_facts to veto_worker;

comment on table veto.calibration_outcome_facts is
  'Private narrow research projection for tactical calibration. Avoids rescanning wide signal_observations evidence history.';
