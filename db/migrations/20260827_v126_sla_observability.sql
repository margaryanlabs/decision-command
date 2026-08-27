-- V126: Observed enterprise SLA metrics and breach assessments.
-- Contract targets and observed performance remain separate.

create table if not exists veto.enterprise_sla_samples (
  sample_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  observed_at timestamptz not null default now(),
  availability_pct numeric,
  decision_latency_p95_ms numeric,
  data_freshness_p95_seconds numeric,
  support_response_minutes numeric,
  entitlement_breach_count integer not null default 0 check(entitlement_breach_count >= 0),
  source_reference text not null,
  methodology_version text not null default 'sla-observability-v1'
);

create index if not exists enterprise_sla_samples_contract_time_idx
  on veto.enterprise_sla_samples(contract_id,observed_at desc);

create table if not exists veto.enterprise_sla_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  window_hours integer not null check(window_hours in (1,24,168,720)),
  generated_at timestamptz not null default now(),
  state text not null check(state in ('HEALTHY','AT_RISK','BREACH')),
  availability_pct numeric,
  decision_latency_p95_ms numeric,
  data_freshness_p95_seconds numeric,
  support_response_minutes numeric,
  entitlement_breach_count integer not null default 0,
  breached_metrics jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  service_credit_eligible boolean not null default false,
  renewal_risk text not null check(renewal_risk in ('LOW','MEDIUM','HIGH')),
  methodology_version text not null default 'sla-observability-v1',
  unique(contract_id,window_hours,methodology_version)
);

alter table veto.enterprise_sla_samples enable row level security;
alter table veto.enterprise_sla_assessments enable row level security;
revoke all on veto.enterprise_sla_samples from anon,authenticated;
revoke all on veto.enterprise_sla_assessments from anon,authenticated;

create or replace function public.veto_current_enterprise_sla()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'window_hours',a.window_hours,
    'generated_at',a.generated_at,
    'state',a.state,
    'availability_pct',a.availability_pct,
    'decision_latency_p95_ms',a.decision_latency_p95_ms,
    'data_freshness_p95_seconds',a.data_freshness_p95_seconds,
    'support_response_minutes',a.support_response_minutes,
    'entitlement_breach_count',a.entitlement_breach_count,
    'breached_metrics',a.breached_metrics,
    'warnings',a.warnings,
    'service_credit_eligible',a.service_credit_eligible,
    'renewal_risk',a.renewal_risk
  ) order by a.window_hours), '[]'::jsonb)
  from veto.pilot_workspace_members m
  join veto.enterprise_contracts c on c.workspace_id=m.workspace_id
  join veto.enterprise_sla_assessments a on a.contract_id=c.contract_id
  where m.user_id=auth.uid() and c.status in ('ACTIVE','SUSPENDED','PENDING_SIGNATURE','DRAFT');
$$;

revoke all on function public.veto_current_enterprise_sla() from public,anon;
grant execute on function public.veto_current_enterprise_sla() to authenticated;

comment on table veto.enterprise_sla_assessments is
  'Observed SLA assessment. service_credit_eligible means human review is warranted; it never issues credits automatically.';
