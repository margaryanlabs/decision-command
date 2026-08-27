-- V127: Renewal / Expansion Intelligence.
-- Recommendations are advisory only; no automatic price, renewal or entitlement changes.

create table if not exists veto.renewal_expansion_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references veto.enterprise_contracts(contract_id) on delete cascade,
  generated_at timestamptz not null default now(),
  state text not null check(state in ('RENEW','EXPAND','HOLD','CHURN_RISK')),
  expansion_candidates jsonb not null default '[]'::jsonb,
  reasons jsonb not null default '[]'::jsonb,
  observed_inputs jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'renewal-expansion-v1'
);

create index if not exists renewal_expansion_contract_time_idx
  on veto.renewal_expansion_assessments(contract_id,generated_at desc);

alter table veto.renewal_expansion_assessments enable row level security;
revoke all on veto.renewal_expansion_assessments from anon,authenticated;

create or replace function public.veto_current_renewal_assessment()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select jsonb_build_object(
    'generated_at',a.generated_at,
    'state',a.state,
    'expansion_candidates',a.expansion_candidates,
    'reasons',a.reasons,
    'observed_inputs',a.observed_inputs
  )
  from veto.pilot_workspace_members m
  join veto.enterprise_contracts c on c.workspace_id=m.workspace_id
  join lateral (
    select * from veto.renewal_expansion_assessments x
    where x.contract_id=c.contract_id order by generated_at desc limit 1
  ) a on true
  where m.user_id=auth.uid()
  order by c.created_at desc limit 1;
$$;

revoke all on function public.veto_current_renewal_assessment() from public,anon;
grant execute on function public.veto_current_renewal_assessment() to authenticated;

comment on table veto.renewal_expansion_assessments is
  'Advisory renewal/expansion evidence. Never auto-renews, reprices or changes entitlements.';
