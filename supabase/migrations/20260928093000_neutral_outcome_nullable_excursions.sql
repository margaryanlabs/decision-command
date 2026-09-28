-- Neutral market decisions intentionally select no directional exposure.
-- Their signed return is 0, but MFE/MAE and target/stop semantics are not
-- applicable and must remain NULL rather than being fabricated as zero/false.

alter table veto.decision_outcomes
  alter column maximum_favorable_excursion_bps drop not null,
  alter column maximum_adverse_excursion_bps drop not null,
  alter column stop_hit drop not null,
  alter column target_hit drop not null;

comment on column veto.decision_outcomes.maximum_favorable_excursion_bps is
  'Directional/execution-path MFE. NULL when target_stop_applicable=false (for example a neutral WAIT/VETO market decision).';
comment on column veto.decision_outcomes.maximum_adverse_excursion_bps is
  'Directional/execution-path MAE. NULL when target_stop_applicable=false (for example a neutral WAIT/VETO market decision).';
comment on column veto.decision_outcomes.stop_hit is
  'Observed stop result when a stop is applicable; NULL for neutral market decisions.';
comment on column veto.decision_outcomes.target_hit is
  'Observed target result when a target is applicable; NULL for neutral market decisions.';
