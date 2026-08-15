create table if not exists veto.market_context_snapshots (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  exchange text not null,
  symbol text not null,
  regime text not null,
  volatility_bucket text not null,
  liquidity_bucket text not null,
  microstructure_bucket text not null,
  session_bucket text not null,
  realized_vol_bps numeric not null,
  context_confidence numeric not null,
  reasons jsonb not null default '[]'::jsonb
);

create table if not exists veto.policy_arbitration_decisions (
  id bigserial primary key,
  decided_at timestamptz not null default now(),
  exchange text not null,
  symbol text not null,
  regime text not null,
  decision text not null check (decision in ('SCALP','INTRADAY','NO_TRADE')),
  confidence numeric not null,
  allocation_cap numeric not null,
  supporting_policy_ids jsonb not null default '[]'::jsonb,
  reason text not null,
  market_context_snapshot_id bigint references veto.market_context_snapshots(id) on delete set null
);

create index if not exists market_context_snapshots_lookup_idx
  on veto.market_context_snapshots(exchange, symbol, regime, observed_at desc);

create index if not exists policy_arbitration_decisions_lookup_idx
  on veto.policy_arbitration_decisions(exchange, symbol, regime, decided_at desc);
