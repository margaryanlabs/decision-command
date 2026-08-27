-- V132: Operator case management for enterprise accounts.
-- Internal workflow only. No contract, pricing, entitlement or execution authority.

create table if not exists veto.enterprise_operator_cases (
  case_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  created_by uuid not null,
  owner_user_id uuid,
  severity text not null check(severity in ('LOW','MEDIUM','HIGH','CRITICAL')),
  status text not null default 'OPEN' check(status in ('OPEN','INVESTIGATING','ACTION_REQUIRED','RESOLVED')),
  title text not null,
  description text,
  source_type text not null check(source_type in ('MANUAL','CUSTOMER_HEALTH','SLA_BREACH','RENEWAL_RISK','ENTITLEMENT','VALUE_EVIDENCE')),
  source_reference text,
  due_at timestamptz,
  remediation_plan text,
  resolution_note text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(status <> 'RESOLVED' or (resolution_note is not null and length(trim(resolution_note)) > 0 and resolved_at is not null))
);

create index if not exists enterprise_operator_cases_contract_idx
  on veto.enterprise_operator_cases(contract_id,status,severity,updated_at desc);
create index if not exists enterprise_operator_cases_owner_idx
  on veto.enterprise_operator_cases(owner_user_id,status,due_at);

create table if not exists veto.enterprise_operator_case_events (
  event_id uuid primary key default gen_random_uuid(),
  case_id uuid not null references veto.enterprise_operator_cases(case_id) on delete cascade,
  actor_user_id uuid not null,
  event_type text not null check(event_type in ('CREATED','STATUS_CHANGED','OWNER_CHANGED','DUE_DATE_CHANGED','PLAN_UPDATED','NOTE_ADDED','RESOLVED','REOPENED')),
  from_value text,
  to_value text,
  note text,
  occurred_at timestamptz not null default now()
);

create index if not exists enterprise_operator_case_events_case_time_idx
  on veto.enterprise_operator_case_events(case_id,occurred_at desc);

alter table veto.enterprise_operator_cases enable row level security;
alter table veto.enterprise_operator_case_events enable row level security;
revoke all on veto.enterprise_operator_cases from anon,authenticated;
revoke all on veto.enterprise_operator_case_events from anon,authenticated;

comment on table veto.enterprise_operator_cases is
  'Internal operator remediation workflow. Cases cannot mutate commercial terms, entitlements, SLA targets, or execution permissions.';
comment on table veto.enterprise_operator_case_events is
  'Append-only audit history for operator case changes.';
