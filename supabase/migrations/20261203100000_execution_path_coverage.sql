alter table veto.decision_outcomes
  add column if not exists path_coverage jsonb;

comment on column veto.decision_outcomes.path_coverage is
  'Execution-path sample count, largest uncovered interval, source gap limit and completeness. NULL for older results and directional assessments.';
comment on column veto.decision_outcomes.stop_hit is
  'True for an observed touch, false when absence is evaluated over a covered execution path, NULL when unknown or not applicable.';
comment on column veto.decision_outcomes.target_hit is
  'True for an observed touch, false when absence is evaluated over a covered execution path, NULL when unknown or not applicable.';
