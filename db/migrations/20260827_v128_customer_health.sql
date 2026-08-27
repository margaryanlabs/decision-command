-- V128: Enterprise customer health / account intelligence.
-- Read-only operational prioritization. No automatic renewal, pricing, or entitlement mutation.

create table if not exists veto.enterprise_customer_health (
  health_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  generated_at timestamptz not null default now(),
  state text not null check(state in ('HEALTHY','WATCH','AT_RISK','CRITICAL')),
  score numeric,
  confidence text not null check(confidence in ('LOW','MEDIUM','HIGH')),
  priority integer not null check(priority between 0 and 100),
  recommended_operator_action text not null,
  reasons jsonb not null default '[]'::jsonb,
  observed_inputs jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'customer-health-v1'
);

create index if not exists enterprise_customer_health_contract_time_idx
  on veto.enterprise_customer_health(contract_id,generated_at desc);
create index if not exists enterprise_customer_health_priority_idx
  on veto.enterprise_customer_health(priority desc,generated_at desc);

alter table veto.enterprise_customer_health enable row level security;
revoke all on veto.enterprise_customer_health from anon,authenticated;

create or replace function public.veto_current_customer_health()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select jsonb_build_object(
    'generated_at',h.generated_at,
    'state',h.state,
    'score',h.score,
    'confidence',h.confidence,
    'priority',h.priority,
    'recommended_operator_action',h.recommended_operator_action,
    'reasons',h.reasons,
    'observed_inputs',h.observed_inputs
  )
  from veto.pilot_workspace_members m
  join veto.enterprise_contracts c on c.workspace_id=m.workspace_id
  join lateral (
    select * from veto.enterprise_customer_health x
    where x.contract_id=c.contract_id order by generated_at desc limit 1
  ) h on true
  where m.user_id=auth.uid()
  order by c.created_at desc limit 1;
$$;

revoke all on function public.veto_current_customer_health() from public,anon;
grant execute on function public.veto_current_customer_health() to authenticated;

comment on table veto.enterprise_customer_health is
  'Operator prioritization only. Health state cannot automatically renew, expand, suspend, price, or change client entitlements.';
