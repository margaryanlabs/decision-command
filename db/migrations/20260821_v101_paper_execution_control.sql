-- V101: paper/shadow execution control plane.
--
-- This migration intentionally does NOT create a live broker/exchange execution
-- path. It creates immutable/auditable paper execution intent and fill records,
-- plus a single-row global control state with the kill switch engaged by default.

create table if not exists veto.execution_control_state (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'DISABLED' check (mode in ('DISABLED','SHADOW','PAPER')),
  kill_switch boolean not null default true,
  maximum_order_notional_usd numeric not null default 1000 check (maximum_order_notional_usd > 0),
  maximum_daily_notional_usd numeric not null default 5000 check (maximum_daily_notional_usd > 0),
  minimum_decision_confidence numeric not null default 70 check (minimum_decision_confidence between 0 and 100),
  maximum_execution_cost_bps numeric not null default 15 check (maximum_execution_cost_bps >= 0),
  minimum_fill_ratio numeric not null default 0.99 check (minimum_fill_ratio > 0 and minimum_fill_ratio <= 1),
  updated_at timestamptz not null default now(),
  updated_by text not null default 'migration'
);

insert into veto.execution_control_state(singleton)
values(true)
on conflict(singleton) do nothing;

create table if not exists veto.paper_execution_intents (
  intent_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references veto.decision_records(decision_id) on delete restrict,
  user_id uuid,
  instrument_id text not null,
  side text not null check (side in ('BUY','SELL')),
  requested_notional_usd numeric not null check (requested_notional_usd > 0),
  approved_notional_usd numeric not null default 0 check (approved_notional_usd >= 0),
  mode text not null check (mode in ('SHADOW','PAPER')),
  gate_decision text not null check (gate_decision in ('ACCEPT','BLOCK')),
  gate_reasons text[] not null default '{}',
  decision_confidence numeric,
  execution_state text,
  estimated_fill_ratio numeric,
  estimated_execution_cost_bps numeric,
  portfolio_limit_breached boolean not null default false,
  control_version text not null,
  decision_created_at timestamptz not null,
  decision_expires_at timestamptz not null,
  evaluated_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(decision_id, mode, control_version)
);

create index if not exists paper_execution_intents_created_idx
  on veto.paper_execution_intents(created_at desc);
create index if not exists paper_execution_intents_decision_idx
  on veto.paper_execution_intents(decision_id);

create table if not exists veto.paper_execution_fills (
  fill_id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  reference_price numeric not null check (reference_price > 0),
  modeled_execution_cost_bps numeric not null check (modeled_execution_cost_bps >= 0),
  fill_price numeric not null check (fill_price > 0),
  filled_notional_usd numeric not null check (filled_notional_usd > 0),
  filled_quantity numeric not null check (filled_quantity > 0),
  filled_at timestamptz not null,
  model_version text not null,
  created_at timestamptz not null default now(),
  unique(intent_id)
);

alter table veto.execution_control_state enable row level security;
alter table veto.paper_execution_intents enable row level security;
alter table veto.paper_execution_fills enable row level security;

-- Browser roles intentionally receive no direct write policy here. Runtime writes
-- must use the dedicated server-side runtime role established by the V83 security
-- migration. Product-facing read models should expose only owner-scoped fields.

comment on table veto.execution_control_state is
  'Global fail-closed execution policy. No LIVE mode exists in V101.';
comment on table veto.paper_execution_intents is
  'Auditable shadow/paper execution gate decisions linked to immutable VETO decisions.';
comment on table veto.paper_execution_fills is
  'Deterministic modeled fills for accepted paper execution intents; never exchange fills.';
