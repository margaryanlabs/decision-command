-- V136: Remediation effectiveness learning.
-- Research-only. Historical effectiveness never auto-promotes or mutates remediation playbooks.

create table if not exists veto.enterprise_remediation_effectiveness (
  effectiveness_id uuid primary key default gen_random_uuid(),
  case_id uuid not null references veto.enterprise_operator_cases(case_id) on delete cascade,
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  recommendation_id uuid references veto.enterprise_remediation_recommendations(recommendation_id) on delete set null,
  playbook_id text,
  evaluated_at timestamptz not null default now(),
  horizon_hours integer not null check(horizon_hours in (24,168,720)),
  status text not null check(status in ('PENDING_EVIDENCE','EFFECTIVE','PARTIALLY_EFFECTIVE','NO_CLEAR_EFFECT','REGRESSED')),
  effectiveness_score numeric,
  recovery_hours numeric,
  improved_dimensions jsonb not null default '[]'::jsonb,
  regressed_dimensions jsonb not null default '[]'::jsonb,
  baseline_snapshot jsonb not null default '{}'::jsonb,
  post_snapshot jsonb not null default '{}'::jsonb,
  evidence_complete boolean not null default false,
  methodology_version text not null default 'remediation-effectiveness-v1',
  unique(case_id,horizon_hours,methodology_version)
);

create index if not exists remediation_effectiveness_playbook_idx
  on veto.enterprise_remediation_effectiveness(playbook_id,status,evaluated_at desc);

create table if not exists veto.enterprise_remediation_playbook_performance (
  playbook_id text primary key,
  evaluated_cases integer not null default 0,
  effective_cases integer not null default 0,
  partial_cases integer not null default 0,
  regressed_cases integer not null default 0,
  effectiveness_rate numeric,
  regression_rate numeric,
  median_recovery_hours numeric,
  sample_status text not null default 'INSUFFICIENT' check(sample_status in ('INSUFFICIENT','OBSERVED','QUALIFIED')),
  updated_at timestamptz not null default now(),
  methodology_version text not null default 'remediation-effectiveness-v1'
);

alter table veto.enterprise_remediation_effectiveness enable row level security;
alter table veto.enterprise_remediation_playbook_performance enable row level security;
revoke all on veto.enterprise_remediation_effectiveness from anon,authenticated;
revoke all on veto.enterprise_remediation_playbook_performance from anon,authenticated;

comment on table veto.enterprise_remediation_effectiveness is
  'Post-resolution evidence comparing pre/post client health, SLA, renewal and value states. Research only.';
comment on table veto.enterprise_remediation_playbook_performance is
  'Aggregated playbook history. Cannot automatically change remediation policy or commercial state.';
