create table if not exists veto.cross_venue_fill_budget_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  symbol text not null,
  action text not null check (action in ('ALLOW','HOLD','BLOCK')),
  target_notional numeric not null check (target_notional >= 0),
  executed_notional numeric not null check (executed_notional >= 0),
  reserved_notional numeric not null check (reserved_notional >= 0),
  available_notional numeric not null check (available_notional >= 0),
  requested_slice_notional numeric not null check (requested_slice_notional >= 0),
  allowed_slice_notional numeric not null check (allowed_slice_notional >= 0),
  reconciliation_clean boolean not null default false,
  reservation_snapshot jsonb not null default '[]'::jsonb,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_venue_fill_budget_latest
  on veto.cross_venue_fill_budget_decisions(execution_group_id, observed_at desc);

create or replace view veto.cross_venue_fill_budget_latest as
select distinct on (execution_group_id) *
from veto.cross_venue_fill_budget_decisions
order by execution_group_id, observed_at desc;
