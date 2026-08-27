-- V114: execution intelligence / venue routing audit layer.

create table if not exists veto.execution_plans (
  execution_plan_id uuid primary key default gen_random_uuid(),
  decision_id uuid,
  organization_id uuid,
  fund_id text,
  instrument_id text not null,
  created_at timestamptz not null default now(),
  state text not null check(state in ('ROUTE','WAIT','VETO')),
  requested_notional_usd numeric not null,
  routable_notional_usd numeric not null,
  expected_edge_bps numeric,
  weighted_cost_bps numeric,
  venue_slices jsonb not null default '[]'::jsonb,
  rejected_venues jsonb not null default '[]'::jsonb,
  reasons jsonb not null default '[]'::jsonb,
  venue_snapshot jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'execution-router-v1'
);

create index if not exists execution_plans_decision_idx
  on veto.execution_plans(decision_id,created_at desc);
create index if not exists execution_plans_instrument_time_idx
  on veto.execution_plans(instrument_id,created_at desc);

alter table veto.execution_plans enable row level security;
revoke all on veto.execution_plans from anon, authenticated;

comment on table veto.execution_plans is
  'Auditable pre-trade venue-routing plans. No live order authority is granted by this table.';
