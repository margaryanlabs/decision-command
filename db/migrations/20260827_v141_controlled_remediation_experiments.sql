-- V141: Controlled remediation experimentation.
-- Experiments may assign champion/challenger playbooks to eligible internal cases,
-- but cannot change the production champion automatically.

create table if not exists veto.remediation_experiments (
  experiment_id uuid primary key default gen_random_uuid(),
  problem_class text not null,
  champion_playbook_id text not null,
  challenger_playbook_id text not null,
  state text not null default 'DRAFT' check(state in ('DRAFT','RUNNING','PAUSED','STOPPED','COMPLETED')),
  rollout_pct numeric not null check(rollout_pct > 0 and rollout_pct <= 100),
  max_cases integer not null check(max_cases > 0),
  min_cases_before_review integer not null default 30 check(min_cases_before_review >= 10),
  stop_regression_rate numeric not null default 0.20 check(stop_regression_rate >= 0 and stop_regression_rate <= 1),
  eligibility jsonb not null default '{}'::jsonb,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  paused_at timestamptz,
  stopped_at timestamptz,
  completed_at timestamptz,
  stop_reason text,
  methodology_version text not null default 'remediation-experiment-v1',
  check(champion_playbook_id <> challenger_playbook_id)
);

create unique index if not exists remediation_experiments_one_running_per_problem_idx
  on veto.remediation_experiments(problem_class)
  where state='RUNNING';

create table if not exists veto.remediation_experiment_assignments (
  assignment_id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references veto.remediation_experiments(experiment_id) on delete cascade,
  case_id uuid not null references veto.enterprise_operator_cases(case_id) on delete cascade,
  assigned_arm text not null check(assigned_arm in ('CHAMPION','CHALLENGER')),
  assigned_playbook_id text not null,
  bucket numeric,
  eligibility_snapshot jsonb not null default '{}'::jsonb,
  assigned_at timestamptz not null default now(),
  methodology_version text not null default 'remediation-experiment-v1',
  unique(experiment_id,case_id)
);

create index if not exists remediation_experiment_assignments_exp_idx
  on veto.remediation_experiment_assignments(experiment_id,assigned_arm,assigned_at desc);

create table if not exists veto.remediation_experiment_guardrails (
  guardrail_id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references veto.remediation_experiments(experiment_id) on delete cascade,
  observed_at timestamptz not null default now(),
  champion_cases integer not null default 0,
  challenger_cases integer not null default 0,
  challenger_regression_rate numeric,
  challenger_effectiveness_rate numeric,
  state text not null check(state in ('INSUFFICIENT','WITHIN_GUARDRAILS','PAUSE_REQUIRED','REVIEW_READY')),
  reason text not null,
  methodology_version text not null default 'remediation-experiment-v1'
);

alter table veto.remediation_experiments enable row level security;
alter table veto.remediation_experiment_assignments enable row level security;
alter table veto.remediation_experiment_guardrails enable row level security;
revoke all on veto.remediation_experiments from anon,authenticated;
revoke all on veto.remediation_experiment_assignments from anon,authenticated;
revoke all on veto.remediation_experiment_guardrails from anon,authenticated;

comment on table veto.remediation_experiments is
  'Human-governed limited challenger rollout. No automatic champion promotion.';
