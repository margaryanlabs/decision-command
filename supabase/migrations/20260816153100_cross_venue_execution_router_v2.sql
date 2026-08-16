create table if not exists veto.cross_venue_execution_route_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  requested_notional_usd numeric not null check (requested_notional_usd > 0),
  route_state text not null check (route_state in ('ROUTE','SPLIT','HOLD','BLOCK')),
  planned_notional_usd numeric not null check (planned_notional_usd >= 0),
  unallocated_notional_usd numeric not null check (unallocated_notional_usd >= 0),
  weighted_expected_cost_bps numeric not null,
  allocations jsonb not null default '[]'::jsonb,
  venue_snapshot_hashes jsonb not null default '[]'::jsonb,
  reason text not null
);

create index if not exists idx_cross_venue_execution_route_latest
  on veto.cross_venue_execution_route_decisions(symbol, context_key, observed_at desc);

create or replace view veto.cross_venue_execution_route_latest as
select distinct on (symbol, context_key) *
from veto.cross_venue_execution_route_decisions
order by symbol, context_key, observed_at desc;
