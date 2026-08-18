-- V101: restart-safe execution control plane for paper/assisted/live-canary stages.
-- Live trading remains feature-gated. This migration stores order intent/state,
-- fills and reconciliation incidents without ever storing raw exchange secrets.

create schema if not exists veto;

create table if not exists veto.execution_orders (
  order_id uuid primary key default gen_random_uuid(),
  user_id uuid,
  decision_id uuid,
  client_order_id text not null unique,
  exchange_order_id text,
  venue text not null,
  instrument_id text not null,
  side text not null check (side in ('BUY','SELL')),
  execution_mode text not null check (execution_mode in ('PAPER','ASSISTED','LIVE_CANARY','AUTONOMOUS')),
  requested_quantity numeric not null check (requested_quantity > 0),
  requested_notional_usd numeric,
  order_type text not null,
  limit_price numeric,
  stop_price numeric,
  state text not null check (state in (
    'CREATED','ACKNOWLEDGED','PARTIALLY_FILLED','FILLED','CANCEL_PENDING',
    'CANCELLED','REPLACE_PENDING','REJECTED','EXPIRED'
  )),
  filled_quantity numeric not null default 0 check (filled_quantity >= 0),
  average_fill_price numeric,
  replace_generation integer not null default 0,
  last_exchange_sequence bigint not null default 0,
  policy_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists execution_orders_active_idx
  on veto.execution_orders (venue, instrument_id, updated_at desc)
  where state not in ('FILLED','CANCELLED','REJECTED','EXPIRED');

create table if not exists veto.execution_fills (
  fill_id uuid primary key default gen_random_uuid(),
  order_id uuid not null references veto.execution_orders(order_id) on delete restrict,
  exchange_fill_id text,
  fill_sequence bigint not null,
  quantity numeric not null check (quantity > 0),
  price numeric not null check (price > 0),
  fee_usd numeric not null default 0,
  liquidity_role text,
  observed_at timestamptz not null,
  raw_reference text,
  created_at timestamptz not null default now(),
  unique (order_id, fill_sequence),
  unique (order_id, exchange_fill_id)
);

create table if not exists veto.execution_reconciliation_incidents (
  incident_id uuid primary key default gen_random_uuid(),
  user_id uuid,
  venue text not null,
  instrument_id text,
  client_order_id text,
  incident_type text not null,
  severity text not null check (severity in ('INFO','WARN','CRITICAL')),
  local_snapshot jsonb not null default '{}'::jsonb,
  exchange_snapshot jsonb not null default '{}'::jsonb,
  required_action text not null,
  detected_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution jsonb not null default '{}'::jsonb
);

create index if not exists execution_reconciliation_open_idx
  on veto.execution_reconciliation_incidents (detected_at desc)
  where resolved_at is null;

alter table veto.execution_orders enable row level security;
alter table veto.execution_fills enable row level security;
alter table veto.execution_reconciliation_incidents enable row level security;

-- Service/runtime writes should use a dedicated server-side role. Browser roles
-- receive no write policy here. Owner-scoped read policies can be added only
-- after the target Supabase auth model is verified in the deployment project.
