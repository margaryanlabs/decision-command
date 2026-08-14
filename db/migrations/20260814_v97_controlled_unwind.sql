create schema if not exists veto;

create table if not exists veto.controlled_unwind_plans (
  unwind_plan_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  trigger text not null,
  emergency boolean not null default false,
  target_effective_leverage numeric not null,
  target_reduction_usd numeric not null,
  planned_reduction_usd numeric not null,
  resulting_effective_leverage numeric not null,
  complete boolean not null,
  status text not null default 'PLANNED' check(status in ('PLANNED','EXECUTING','VERIFIED','FAILED','CANCELLED')),
  instructions jsonb not null default '[]'::jsonb,
  before_snapshot jsonb not null default '{}'::jsonb,
  after_snapshot jsonb,
  failure_detail text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists controlled_unwind_plans_session_created_idx
  on veto.controlled_unwind_plans(session_id,created_at desc);

create table if not exists veto.margin_optimization_snapshots (
  margin_snapshot_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  global_equity_usd numeric not null,
  global_gross_notional_usd numeric not null,
  global_effective_leverage numeric not null,
  recommendations jsonb not null default '[]'::jsonb,
  calculation_version text not null default 'margin-optimizer-v1',
  created_at timestamptz not null default now()
);

create table if not exists veto.unwind_execution_steps (
  unwind_step_id uuid primary key default gen_random_uuid(),
  unwind_plan_id uuid not null references veto.controlled_unwind_plans(unwind_plan_id) on delete cascade,
  step_no integer not null,
  exchange text not null,
  symbol text not null,
  action text not null check(action in ('REDUCE','EXIT')),
  requested_reduce_notional_usd numeric not null,
  requested_reduce_fraction numeric not null,
  execution_order_id uuid references veto.execution_orders(execution_order_id),
  state text not null default 'PENDING' check(state in ('PENDING','SUBMITTED','FILLED','VERIFIED','FAILED')),
  realized_reduce_notional_usd numeric,
  realized_slippage_bps numeric,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(unwind_plan_id,step_no)
);

alter table veto.controlled_unwind_plans enable row level security;
alter table veto.margin_optimization_snapshots enable row level security;
alter table veto.unwind_execution_steps enable row level security;
revoke all on veto.controlled_unwind_plans from anon, authenticated;
revoke all on veto.margin_optimization_snapshots from anon, authenticated;
revoke all on veto.unwind_execution_steps from anon, authenticated;

comment on table veto.controlled_unwind_plans is 'Auditable global deleveraging plans generated before any forced multi-venue unwind.';
comment on table veto.unwind_execution_steps is 'Stepwise unwind execution truth; each step must be reconciled before advancing.';
