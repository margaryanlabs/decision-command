-- V138: Remediation policy challenger / shadow comparison governance.
-- Historical matched-cohort comparison only. No counterfactual claims and no automatic playbook promotion.

create table if not exists veto.enterprise_remediation_policy_registry (
  problem_class text not null,
  playbook_id text not null,
  role text not null check(role in ('CHAMPION','CHALLENGER','RETIRED')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(problem_class,playbook_id)
);

create unique index if not exists remediation_policy_one_champion_idx
  on veto.enterprise_remediation_policy_registry(problem_class)
  where role='CHAMPION' and enabled=true;

create table if not exists veto.enterprise_remediation_policy_comparisons (
  comparison_id uuid primary key default gen_random_uuid(),
  problem_class text not null,
  champion_playbook_id text not null,
  challenger_playbook_id text not null,
  generated_at timestamptz not null default now(),
  champion_cases integer not null,
  challenger_cases integer not null,
  status text not null check(status in ('INSUFFICIENT','NO_ADVANTAGE','CONTINUE_SHADOW','PROMOTION_REVIEW','REJECT_CHALLENGER')),
  effectiveness_delta numeric,
  regression_delta numeric,
  recovery_hours_delta numeric,
  reasons jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'remediation-policy-challenger-v1'
);

create index if not exists remediation_policy_comparison_lookup_idx
  on veto.enterprise_remediation_policy_comparisons(problem_class,challenger_playbook_id,generated_at desc);

alter table veto.enterprise_remediation_policy_registry enable row level security;
alter table veto.enterprise_remediation_policy_comparisons enable row level security;
revoke all on veto.enterprise_remediation_policy_registry from anon,authenticated;
revoke all on veto.enterprise_remediation_policy_comparisons from anon,authenticated;

comment on table veto.enterprise_remediation_policy_comparisons is
  'Research-only matched-cohort playbook comparisons. PROMOTION_REVIEW requires human governance review and never changes production policy automatically.';
