-- V107: sample-gated hypothesis outcome memory for VETO FIO.
-- This is descriptive memory, not causal truth. Hypothesis priors may only be
-- adjusted after minimum sample and only within bounded limits.

create table if not exists veto.intelligence_hypothesis_outcomes (
  hypothesis_outcome_id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references veto.intelligence_assessments(assessment_id) on delete cascade,
  hypothesis_id uuid not null references veto.intelligence_hypotheses(hypothesis_id) on delete cascade,
  horizon text not null,
  hypothesis_status text not null,
  posterior_score numeric not null check (posterior_score between 0 and 1),
  hypothesis_coverage numeric not null check (hypothesis_coverage between 0 and 1),
  intelligence_outcome_classification text not null,
  materiality numeric not null check (materiality between 0 and 1),
  association_label text not null check (association_label in (
    'SUPPORTED_WITH_USEFUL_OUTCOME','SUPPORTED_WITH_FALSE_ALARM',
    'CONTESTED_WITH_MATERIAL_OUTCOME','REJECTED_WITH_MATERIAL_OUTCOME',
    'INCONCLUSIVE'
  )),
  market_regime text,
  observed_at timestamptz not null,
  methodology_version text not null default 'hypothesis-memory-v1',
  created_at timestamptz not null default now(),
  unique(assessment_id,hypothesis_id,horizon)
);

create index if not exists intelligence_hypothesis_outcomes_hypothesis_idx
  on veto.intelligence_hypothesis_outcomes(hypothesis_id, observed_at desc);
create index if not exists intelligence_hypothesis_outcomes_regime_idx
  on veto.intelligence_hypothesis_outcomes(market_regime, observed_at desc)
  where market_regime is not null;

create table if not exists veto.intelligence_hypothesis_performance (
  hypothesis_key text not null,
  target_class text not null default 'GLOBAL',
  market_regime text not null default 'ALL',
  computed_at timestamptz not null,
  methodology_version text not null,
  n integer not null check (n >= 0),
  useful_support_rate numeric,
  false_alarm_rate numeric,
  material_outcome_rate numeric,
  mean_materiality numeric,
  observed_prior numeric,
  suggested_prior numeric,
  sample_status text not null check (sample_status in ('INSUFFICIENT','OBSERVED')),
  primary key(hypothesis_key,target_class,market_regime)
);

alter table veto.intelligence_hypothesis_outcomes enable row level security;
alter table veto.intelligence_hypothesis_performance enable row level security;
revoke all on veto.intelligence_hypothesis_outcomes from anon, authenticated;
revoke all on veto.intelligence_hypothesis_performance from anon, authenticated;

comment on table veto.intelligence_hypothesis_outcomes is
  'Observed relationship between a pre-existing hypothesis assessment and later verified intelligence outcome; not causal ground truth.';
comment on table veto.intelligence_hypothesis_performance is
  'Sample-gated descriptive hypothesis performance used only for bounded prior suggestions.';
