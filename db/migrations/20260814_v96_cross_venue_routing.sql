create schema if not exists veto;

create table if not exists veto.cross_venue_portfolio_snapshots (
  cross_venue_snapshot_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  total_equity_usd numeric not null,
  total_available_usd numeric not null,
  gross_exposure_usd numeric not null,
  net_exposure_usd numeric not null,
  effective_leverage numeric not null,
  margin_utilization numeric not null,
  min_liquidation_distance_fraction numeric,
  correlated_liquidation_pressure numeric not null,
  action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
  size_multiplier numeric not null check (size_multiplier >= 0 and size_multiplier <= 1),
  reasons jsonb not null default '[]'::jsonb,
  account_state jsonb not null default '[]'::jsonb,
  position_state jsonb not null default '[]'::jsonb,
  calculation_version text not null default 'cross-venue-risk-v1',
  created_at timestamptz not null default now()
);

create index if not exists cross_venue_portfolio_snapshots_created_idx
  on veto.cross_venue_portfolio_snapshots(created_at desc);
create index if not exists cross_venue_portfolio_snapshots_session_created_idx
  on veto.cross_venue_portfolio_snapshots(session_id, created_at desc);

create table if not exists veto.venue_route_decisions (
  venue_route_decision_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  decision_id uuid,
  canonical_symbol text not null,
  side text not null,
  requested_notional_usd numeric not null,
  selected_exchange text,
  action text not null check (action in ('ROUTE','NO_TRADE')),
  route_score numeric not null,
  expected_cost_bps numeric,
  reason text not null,
  candidates jsonb not null default '[]'::jsonb,
  calculation_version text not null default 'venue-router-v1',
  created_at timestamptz not null default now()
);

create index if not exists venue_route_decisions_created_idx
  on veto.venue_route_decisions(created_at desc);
create index if not exists venue_route_decisions_symbol_created_idx
  on veto.venue_route_decisions(canonical_symbol,created_at desc);

alter table veto.cross_venue_portfolio_snapshots enable row level security;
alter table veto.venue_route_decisions enable row level security;
revoke all on veto.cross_venue_portfolio_snapshots from anon, authenticated;
revoke all on veto.venue_route_decisions from anon, authenticated;

comment on table veto.cross_venue_portfolio_snapshots is 'Global portfolio risk truth across all connected venues; no credentials.';
comment on table veto.venue_route_decisions is 'Auditable venue selection decisions using cost, depth, health and account-risk penalties.';
