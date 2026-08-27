-- V134: Automated case recommendations / remediation playbooks.
-- Advisory only. Recommendations cannot mutate contracts, entitlements, pricing, SLA targets, or execution permissions.

create table if not exists veto.enterprise_remediation_recommendations (
  recommendation_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  case_id uuid references veto.enterprise_operator_cases(case_id) on delete set null,
  generated_at timestamptz not null default now(),
  playbook_id text not null,
  severity text not null check(severity in ('LOW','MEDIUM','HIGH','CRITICAL')),
  title text not null,
  recommended_actions jsonb not null default '[]'::jsonb,
  evidence_required jsonb not null default '[]'::jsonb,
  stop_conditions jsonb not null default '[]'::jsonb,
  confidence text not null check(confidence in ('LOW','MEDIUM','HIGH')),
  source_snapshot jsonb not null default '{}'::jsonb,
  review_state text not null default 'PROPOSED' check(review_state in ('PROPOSED','ACCEPTED','REJECTED','SUPERSEDED')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  methodology_version text not null default 'enterprise-remediation-v1'
);

create index if not exists remediation_recommendations_contract_time_idx
  on veto.enterprise_remediation_recommendations(contract_id,generated_at desc);
create index if not exists remediation_recommendations_case_idx
  on veto.enterprise_remediation_recommendations(case_id,generated_at desc);

alter table veto.enterprise_remediation_recommendations enable row level security;
revoke all on veto.enterprise_remediation_recommendations from anon,authenticated;

comment on table veto.enterprise_remediation_recommendations is
  'Operator-reviewed remediation proposals. Advisory only; no automatic commercial, entitlement or execution authority.';
