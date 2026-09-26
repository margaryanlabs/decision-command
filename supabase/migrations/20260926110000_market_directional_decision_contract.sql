-- Additive contract extension for non-executable public market decisions.
-- Existing execution proposals retain their strict geometry through a
-- decision-kind check; MARKET_DIRECTIONAL records are reference-price
-- assessments and must never carry invented order parameters.

alter table veto.decision_records
  add column if not exists decision_kind text not null default 'EXECUTION_PROPOSAL',
  add column if not exists decision_fingerprint text,
  add column if not exists market_type text,
  add column if not exists market_state text,
  add column if not exists regime text,
  add column if not exists market_safety jsonb,
  add column if not exists data_quality_score numeric,
  add column if not exists feature_schema_version text,
  add column if not exists multimodel_evidence_references text[] not null default '{}'::text[],
  add column if not exists source_timestamps jsonb not null default '{}'::jsonb;

alter table veto.decision_records
  alter column stop drop not null,
  alter column target drop not null,
  alter column position_size drop not null;

alter table veto.decision_records
  drop constraint if exists decision_records_execution_geometry_check;

alter table veto.decision_records
  add constraint decision_records_execution_geometry_check
  check (
    (
      decision_kind = 'MARKET_DIRECTIONAL'
      and entry > 0
      and stop is null
      and target is null
      and position_size is null
    )
    or (
      decision_kind <> 'MARKET_DIRECTIONAL'
      and entry > 0
      and stop > 0
      and target > 0
      and position_size > 0
    )
  ) not valid;

alter table veto.decision_outcomes
  add column if not exists entry_reference_price numeric,
  add column if not exists absolute_move_bps numeric,
  add column if not exists transaction_cost_adjusted_outcome_bps numeric,
  add column if not exists benchmark_outcome_bps numeric,
  add column if not exists market_regime_at_decision text,
  add column if not exists market_regime_at_outcome text,
  add column if not exists outcome_kind text not null default 'EXECUTION_PATH',
  add column if not exists target_stop_applicable boolean not null default true;

alter table veto.counterfactual_outcomes
  add column if not exists alternative_action text not null default 'SELECTED',
  add column if not exists horizon text,
  add column if not exists hypothetical_return_bps numeric,
  add column if not exists estimated_cost_bps numeric,
  add column if not exists hypothetical_drawdown_bps numeric,
  add column if not exists hypothetical_mfe_bps numeric,
  add column if not exists hypothetical_mae_bps numeric;

alter table veto.counterfactual_outcomes
  drop constraint if exists counterfactual_outcomes_classification_check,
  add constraint counterfactual_outcomes_classification_check
  check (
    classification = any (
      array[
        'TRUE_VETO',
        'FALSE_VETO',
        'TRUE_APPROVAL',
        'FALSE_APPROVAL',
        'INDETERMINATE',
        'HYPOTHETICAL'
      ]::text[]
    )
  );

alter table veto.counterfactual_outcomes
  drop constraint if exists counterfactual_outcomes_decision_id_outcome_id_methodology__key,
  add constraint counterfactual_outcomes_decision_id_outcome_id_methodology_action_key
  unique (decision_id, outcome_id, methodology_version, alternative_action);

create index if not exists decision_records_market_directional_latest_idx
  on veto.decision_records(instrument_id, direction, created_at desc)
  where decision_kind = 'MARKET_DIRECTIONAL';

comment on column veto.decision_records.decision_kind is
  'EXECUTION_PROPOSAL has a real entry/stop/target/size; MARKET_DIRECTIONAL is a non-executable public reference-price assessment.';

comment on column veto.decision_outcomes.outcome_kind is
  'EXECUTION_PATH applies order barriers; MARKET_DIRECTIONAL measures only the reference-price directional path.';

comment on column veto.counterfactual_outcomes.alternative_action is
  'Selected or hypothetical LONG/SHORT/WAIT action; hypothetical rows are not executions.';
