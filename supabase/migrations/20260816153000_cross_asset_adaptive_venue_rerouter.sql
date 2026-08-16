create table if not exists veto.cross_asset_adaptive_venue_reroute_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  requested_remaining_usd numeric not null check (requested_remaining_usd >= 0),
  planned_usd numeric not null check (planned_usd >= 0),
  residual_usd numeric not null check (residual_usd >= 0),
  action text not null check (action in ('KEEP','REALLOCATE','HOLD','BLOCK')),
  allocations jsonb not null default '[]'::jsonb,
  excluded_venues jsonb not null default '[]'::jsonb,
  feedback_snapshot jsonb not null default '[]'::jsonb,
  reason text not null
);

create index if not exists idx_cross_asset_adaptive_venue_reroute_latest
  on veto.cross_asset_adaptive_venue_reroute_decisions(symbol, context_key, observed_at desc);

create or replace view veto.cross_asset_adaptive_venue_reroute_latest as
select distinct on (symbol, context_key) *
from veto.cross_asset_adaptive_venue_reroute_decisions
order by symbol, context_key, observed_at desc;
