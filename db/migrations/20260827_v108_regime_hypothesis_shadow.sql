-- V108: regime-conditional hypothesis memory + shadow challenger.
-- Research-only. Learned priors cannot alter production assessments through this schema.

alter table veto.intelligence_assessments
  add column if not exists market_regime text,
  add column if not exists regime_confidence numeric,
  add column if not exists regime_model_version text;

alter table veto.intelligence_hypothesis_outcomes
  add column if not exists target text;

create index if not exists intelligence_assessments_regime_time_idx
  on veto.intelligence_assessments(market_regime, generated_at desc);
create index if not exists intelligence_hypothesis_outcomes_regime_idx
  on veto.intelligence_hypothesis_outcomes(market_regime, observed_at desc);

create table if not exists veto.intelligence_hypothesis_shadow_runs (
  shadow_id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references veto.intelligence_assessments(assessment_id) on delete cascade,
  hypothesis_id uuid not null references veto.intelligence_hypotheses(hypothesis_id) on delete cascade,
  horizon text not null,
  target text not null,
  market_regime text not null,
  baseline_prior numeric not null check (baseline_prior between 0 and 1),
  challenger_prior numeric not null check (challenger_prior between 0 and 1),
  observed_posterior numeric not null check (observed_posterior between 0 and 1),
  challenger_posterior numeric not null check (challenger_posterior between 0 and 1),
  evaluation_target numeric check (evaluation_target between 0 and 1),
  baseline_brier numeric,
  challenger_brier numeric,
  delta_brier numeric,
  outcome_classification text not null,
  materiality numeric not null default 0 check (materiality between 0 and 1),
  methodology_version text not null,
  created_at timestamptz not null default now(),
  unique(assessment_id,hypothesis_id,horizon,methodology_version)
);

create index if not exists intelligence_hypothesis_shadow_regime_idx
  on veto.intelligence_hypothesis_shadow_runs(target,market_regime,created_at desc);

create table if not exists veto.intelligence_hypothesis_shadow_performance (
  hypothesis_key text not null,
  target_class text not null,
  market_regime text not null,
  computed_at timestamptz not null,
  methodology_version text not null,
  n integer not null default 0,
  baseline_brier numeric,
  challenger_brier numeric,
  mean_delta_brier numeric,
  challenger_win_rate numeric,
  material_sample_rate numeric,
  status text not null check (status in ('INSUFFICIENT','HOLD_SHADOW','PROMOTION_REVIEW')),
  details jsonb not null default '{}'::jsonb,
  primary key(hypothesis_key,target_class,market_regime)
);

alter table veto.intelligence_hypothesis_shadow_runs enable row level security;
alter table veto.intelligence_hypothesis_shadow_performance enable row level security;
revoke all on veto.intelligence_hypothesis_shadow_runs from anon, authenticated;
revoke all on veto.intelligence_hypothesis_shadow_performance from anon, authenticated;

comment on table veto.intelligence_hypothesis_shadow_runs is
  'Research-only replay of learned regime-specific priors using the same evidence likelihood implied by the production assessment.';
comment on table veto.intelligence_hypothesis_shadow_performance is
  'Sample-gated challenger-vs-baseline hypothesis prior comparison. PROMOTION_REVIEW is not automatic production promotion.';
