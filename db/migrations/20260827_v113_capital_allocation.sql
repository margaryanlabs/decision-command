-- V113: Auditable capital allocation decisions.
-- Allocation is advisory/risk-limiting and has no execution authority.

create table if not exists veto.capital_allocation_assessments (
  allocation_id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  user_id uuid,
  account_id text,
  decision_id uuid,
  instrument_id text not null,
  assessed_at timestamptz not null default now(),
  proposed_notional_usd numeric not null default 0,
  maximum_notional_usd numeric not null default 0,
  maximum_notional_pct_equity numeric not null default 0,
  state text not null check(state in ('ALLOW','REDUCE','VETO')),
  binding_constraint text not null,
  constraint_limits_usd jsonb not null default '{}'::jsonb,
  reasons jsonb not null default '[]'::jsonb,
  input_snapshot jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'capital-allocation-v1'
);

create index if not exists capital_allocation_decision_idx
  on veto.capital_allocation_assessments(decision_id,assessed_at desc);
create index if not exists capital_allocation_org_idx
  on veto.capital_allocation_assessments(organization_id,assessed_at desc);
create index if not exists capital_allocation_user_idx
  on veto.capital_allocation_assessments(user_id,account_id,assessed_at desc);

alter table veto.capital_allocation_assessments enable row level security;

-- Keep writes service-side. Read policies should be added only after explicit org membership/RBAC wiring.
revoke all on veto.capital_allocation_assessments from anon, authenticated;

comment on table veto.capital_allocation_assessments is
  'Immutable-style audit records explaining the maximum capital allowed by independent risk constraints. No order execution authority.';
