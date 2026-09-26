-- P0: make calibration refresh gating index-backed.
-- This is additive and keeps every historical calibration fact intact.
-- The runner probes a bounded post-summary delta before it permits an
-- expensive full-history percentile/attribution refresh.
create index if not exists calibration_outcome_facts_model_materialized_idx
  on veto.calibration_outcome_facts(model_version, materialized_at asc);

comment on index veto.calibration_outcome_facts_model_materialized_idx is
  'Supports bounded incremental calibration refresh checks without repeatedly scanning full fact history.';
