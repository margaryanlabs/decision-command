create schema if not exists veto;

create table if not exists veto.private_stream_state (
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  connected boolean not null default false,
  authenticated boolean not null default false,
  last_event_at timestamptz,
  last_heartbeat_at timestamptz,
  reconnect_count bigint not null default 0,
  status text not null default 'STALE' check (status in ('LIVE','STALE','DISCONNECTED')),
  detail text,
  updated_at timestamptz not null default now(),
  primary key(session_id,exchange)
);

create table if not exists veto.private_execution_events (
  event_id bigserial primary key,
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  event_type text not null check (event_type in ('ORDER','FILL','POSITION','ACCOUNT','HEARTBEAT','INCIDENT')),
  symbol text,
  event_ts timestamptz not null,
  received_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);
create index if not exists private_execution_events_session_ts_idx on veto.private_execution_events(session_id,event_ts desc);
create index if not exists private_execution_events_symbol_ts_idx on veto.private_execution_events(symbol,event_ts desc) where symbol is not null;

create table if not exists veto.position_ledgers (
  ledger_id bigserial primary key,
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  symbol text not null,
  event_ts timestamptz not null,
  realized_pnl_usd numeric not null default 0,
  fee_usd numeric not null default 0,
  funding_usd numeric not null default 0,
  net_realized_pnl_usd numeric not null default 0,
  raw jsonb not null default '{}'::jsonb
);
create index if not exists position_ledgers_session_ts_idx on veto.position_ledgers(session_id,event_ts desc);

create table if not exists veto.kill_switch_state (
  singleton boolean primary key default true check (singleton),
  active boolean not null default false,
  reason text,
  activated_at timestamptz,
  cleared_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into veto.kill_switch_state(singleton,active) values(true,false) on conflict(singleton) do nothing;

create table if not exists veto.protective_order_state (
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  symbol text not null,
  position_side text not null,
  position_qty numeric not null,
  stop_verified boolean not null default false,
  stop_order_id text,
  stop_price numeric,
  take_profit_verified boolean not null default false,
  take_profit_order_id text,
  take_profit_price numeric,
  last_verified_at timestamptz,
  incident_open boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(session_id,exchange,symbol,position_side)
);

alter table veto.private_stream_state enable row level security;
alter table veto.private_execution_events enable row level security;
alter table veto.position_ledgers enable row level security;
alter table veto.kill_switch_state enable row level security;
alter table veto.protective_order_state enable row level security;

revoke all on veto.private_stream_state from anon, authenticated;
revoke all on veto.private_execution_events from anon, authenticated;
revoke all on veto.position_ledgers from anon, authenticated;
revoke all on veto.kill_switch_state from anon, authenticated;
revoke all on veto.protective_order_state from anon, authenticated;

comment on table veto.private_execution_events is 'Normalized private venue events. No API credentials or secrets.';
comment on table veto.kill_switch_state is 'Single global fail-closed execution halt state.';
comment on table veto.protective_order_state is 'Exchange-verified protective stop/take-profit coverage for open positions.';
