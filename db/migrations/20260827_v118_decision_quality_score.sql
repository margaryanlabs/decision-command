-- V118: Institutional Decision Quality Score / Track Record.
-- Derived research layer. Never use a single score to authorize execution.

create table if not exists veto.decision_quality_scorecards (
  scorecard_id uuid primary key default gen_random_uuid(),
  scope_key text not null,
  model_version text not null,
  computed_at timestamptz not null default now(),
  sample_status text not null check(sample_status in ('INSUFFICIENT','OBSERVED')),
  n_closed_loop integer not null default 0,
  overall_score numeric,
  calibration_score numeric,
  coverage_score numeric,
  net_edge_score numeric,
  veto_quality_score numeric,
  execution_score numeric,
  regime_robustness_score numeric,
  weaknesses jsonb not null default '[]'::jsonb,
  raw_metrics jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'decision-quality-v1',
  unique(scope_key,model_version,methodology_version)
);

create index if not exists decision_quality_model_idx
  on veto.decision_quality_scorecards(model_version,computed_at desc);

alter table veto.decision_quality_scorecards enable row level security;
revoke all on veto.decision_quality_scorecards from anon,authenticated;

create or replace view veto.decision_quality_latest as
select distinct on (scope_key,model_version)
  scorecard_id,scope_key,model_version,computed_at,sample_status,n_closed_loop,
  overall_score,calibration_score,coverage_score,net_edge_score,veto_quality_score,
  execution_score,regime_robustness_score,weaknesses,raw_metrics,methodology_version
from veto.decision_quality_scorecards
order by scope_key,model_version,computed_at desc;

comment on table veto.decision_quality_scorecards is
  'Multi-dimensional institutional track record. Overall score remains null until minimum verified sample is met.';
