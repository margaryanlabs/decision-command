create schema if not exists veto;

create table if not exists veto.sequential_edge_state (
  exchange text not null,
  symbol text not null,
  strategy_mode text not null,
  primary_regime text not null,
  policy_id text not null,
  observations integer not null default 0,
  posterior_alive numeric not null,
  log_odds_alive numeric not null,
  state text not null check (state in ('HEALTHY','WATCH','QUARANTINE')),
  reason text not null,
  updated_at timestamptz not null default now(),
  primary key (exchange, symbol, strategy_mode, primary_regime, policy_id)
);

create index if not exists sequential_edge_state_status_idx
  on veto.sequential_edge_state(state, updated_at desc);
