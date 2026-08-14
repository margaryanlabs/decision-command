create schema if not exists veto;

create table if not exists veto.execution_instrument_rules (
  exchange text not null,
  symbol text not null,
  tick_size numeric not null,
  step_size numeric not null,
  min_qty numeric not null,
  min_notional numeric not null default 0,
  contract_value numeric not null default 1,
  max_leverage numeric,
  venue_status text not null,
  observed_at timestamptz not null default now(),
  raw jsonb not null default '{}'::jsonb,
  primary key(exchange,symbol)
);

create table if not exists veto.execution_economics (
  execution_order_id uuid primary key references veto.execution_orders(execution_order_id) on delete cascade,
  decision_reference_price numeric,
  entry_vwap numeric,
  exit_vwap numeric,
  gross_pnl_usd numeric not null default 0,
  fees_usd numeric not null default 0,
  funding_usd numeric not null default 0,
  net_pnl_usd numeric not null default 0,
  turnover_usd numeric not null default 0,
  realized_slippage_bps numeric,
  expected_edge_bps numeric,
  expected_spread_bps numeric,
  expected_slippage_bps numeric,
  expected_fee_bps numeric,
  expected_funding_bps numeric,
  expected_net_edge_bps numeric,
  computed_at timestamptz not null default now()
);

create table if not exists veto.execution_position_snapshots (
  snapshot_id bigserial primary key,
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  symbol text not null,
  side text not null check(side in ('LONG','SHORT','FLAT')),
  qty numeric not null,
  entry_price numeric,
  mark_price numeric,
  liquidation_price numeric,
  unrealized_pnl_usd numeric,
  leverage numeric,
  margin_mode text,
  source text not null default 'EXCHANGE',
  observed_at timestamptz not null default now(),
  raw jsonb not null default '{}'::jsonb
);
create index if not exists execution_position_snapshot_lookup_idx on veto.execution_position_snapshots(exchange,symbol,observed_at desc);

create table if not exists veto.execution_reconciliation (
  reconciliation_id bigserial primary key,
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  local_open_orders integer not null,
  exchange_open_orders integer not null,
  local_positions integer not null,
  exchange_positions integer not null,
  mismatch boolean not null,
  mismatch_detail jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null default now()
);

alter table veto.execution_instrument_rules enable row level security;
alter table veto.execution_economics enable row level security;
alter table veto.execution_position_snapshots enable row level security;
alter table veto.execution_reconciliation enable row level security;

comment on table veto.execution_instrument_rules is 'Latest exchange-native precision, quantity, notional and contract rules used before order admission.';
comment on table veto.execution_economics is 'Cost-adjusted realized and expected execution economics; gross PnL alone is never sufficient proof of edge.';
comment on table veto.execution_reconciliation is 'Durable evidence that local execution state agrees with the venue before new risk is admitted.';
