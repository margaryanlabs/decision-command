create table if not exists veto.cross_venue_execution_saga_recovery_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  symbol text not null,
  recovery_state text not null check (recovery_state in ('RESUME','HOLD','EMERGENCY_DERISK','BLOCKED')),
  target_notional numeric not null check (target_notional > 0),
  reconciled_executed_notional numeric not null check (reconciled_executed_notional >= 0),
  active_reserved_notional numeric not null check (active_reserved_notional >= 0),
  available_notional numeric not null check (available_notional >= 0),
  overfill_notional numeric not null check (overfill_notional >= 0),
  account_position_notional numeric not null check (account_position_notional >= 0),
  unresolved_reservations jsonb not null default '[]'::jsonb,
  durable_snapshot jsonb not null default '[]'::jsonb,
  venue_reconciliation_snapshot jsonb not null default '[]'::jsonb,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_venue_execution_saga_recovery_latest
  on veto.cross_venue_execution_saga_recovery_decisions(execution_group_id, observed_at desc);

create or replace view veto.cross_venue_execution_saga_recovery_latest as
select distinct on (execution_group_id) *
from veto.cross_venue_execution_saga_recovery_decisions
order by execution_group_id, observed_at desc;
