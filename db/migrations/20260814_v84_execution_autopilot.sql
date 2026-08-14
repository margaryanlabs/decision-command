create schema if not exists veto;

create table if not exists veto.execution_sessions (
  session_id uuid primary key default gen_random_uuid(),
  environment text not null check (environment in ('PAPER','SHADOW','LIVE')),
  exchange text not null,
  risk_mode text not null check (risk_mode in ('CONSERVATIVE','BALANCED','AGGRESSIVE')),
  requested_daily_target_usd numeric,
  max_daily_loss_usd numeric not null,
  max_consecutive_losses integer not null,
  user_max_leverage numeric not null,
  status text not null default 'ARMED' check (status in ('ARMED','RUNNING','HALTED','CLOSED')),
  halt_reason text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists veto.execution_orders (
  execution_order_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  decision_id uuid,
  client_order_id text not null unique,
  exchange_order_id text,
  exchange text not null,
  symbol text not null,
  side text not null check (side in ('BUY','SELL')),
  order_type text not null check (order_type in ('MARKET','LIMIT')),
  requested_qty numeric not null,
  requested_price numeric,
  requested_leverage numeric not null,
  reduce_only boolean not null default false,
  stop_loss numeric,
  take_profit numeric,
  status text not null,
  submit_attempts integer not null default 0,
  last_exchange_payload jsonb not null default '{}'::jsonb,
  rejection_reason text,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  terminal_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists execution_orders_session_created_idx on veto.execution_orders(session_id, created_at desc);
create index if not exists execution_orders_open_idx on veto.execution_orders(exchange, symbol, status) where status in ('PENDING_SUBMIT','ACCEPTED','PARTIALLY_FILLED','UNKNOWN');

create table if not exists veto.execution_fills (
  fill_id text primary key,
  execution_order_id uuid not null references veto.execution_orders(execution_order_id) on delete cascade,
  exchange text not null,
  symbol text not null,
  side text not null,
  price numeric not null,
  qty numeric not null,
  fee numeric,
  fee_asset text,
  liquidity_role text,
  exchange_ts timestamptz,
  received_at timestamptz not null default now(),
  raw jsonb not null default '{}'::jsonb
);

create table if not exists veto.execution_incidents (
  incident_id bigserial primary key,
  session_id uuid references veto.execution_sessions(session_id) on delete set null,
  severity text not null check (severity in ('INFO','WARN','CRITICAL')),
  incident_type text not null,
  exchange text,
  symbol text,
  detail text not null,
  raw jsonb not null default '{}'::jsonb,
  detected_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists veto.execution_risk_snapshots (
  snapshot_id bigserial primary key,
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  equity_usd numeric not null,
  realized_pnl_today_usd numeric not null,
  unrealized_pnl_usd numeric not null,
  gross_notional_usd numeric not null,
  net_notional_usd numeric not null,
  margin_used_usd numeric not null,
  consecutive_losses integer not null,
  daily_drawdown_pct numeric not null,
  circuit_breaker boolean not null,
  reason text,
  observed_at timestamptz not null default now()
);

create or replace function veto.guard_live_execution_session()
returns trigger language plpgsql as $$
begin
  if new.environment = 'LIVE' and new.status in ('ARMED','RUNNING') then
    if not exists (
      select 1 from public.veto_proof_edge_latest p
      where p.verdict = 'PROVEN'
        and coalesce(p.sample_size,0) >= 120
        and coalesce(p.expectancy_bps,0) > 0
        and coalesce(p.profit_factor,0) >= 1.10
        and coalesce(p.max_drawdown_bps,999999) <= 180
        and coalesce(p.calibration_error,1) <= 0.18
    ) then
      raise exception 'LIVE execution blocked: proof-of-edge boundary not satisfied';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists execution_sessions_live_guard on veto.execution_sessions;
create trigger execution_sessions_live_guard
before insert or update of environment,status on veto.execution_sessions
for each row execute function veto.guard_live_execution_session();

alter table veto.execution_sessions enable row level security;
alter table veto.execution_orders enable row level security;
alter table veto.execution_fills enable row level security;
alter table veto.execution_incidents enable row level security;
alter table veto.execution_risk_snapshots enable row level security;

comment on table veto.execution_orders is 'Durable idempotent order intent/journal. Secrets are never stored here.';
comment on table veto.execution_incidents is 'Execution-plane failures, venue degradation, reconciliation failures and circuit-breaker events.';
