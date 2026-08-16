create table if not exists veto.cross_venue_reservation_recovery_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  recovery_state text not null check (recovery_state in ('ACTIVE','RECONCILE_REQUIRED','RECOVERED','HOLD','BLOCKED')),
  active_reserved_notional numeric not null check (active_reserved_notional >= 0),
  released_notional numeric not null check (released_notional >= 0),
  confirmed_filled_notional numeric not null check (confirmed_filled_notional >= 0),
  unresolved_reservations jsonb not null default '[]'::jsonb,
  reconciliation_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_venue_reservation_recovery_latest
  on veto.cross_venue_reservation_recovery_decisions(execution_group_id, observed_at desc);

create or replace view veto.cross_venue_reservation_recovery_latest as
select distinct on (execution_group_id) *
from veto.cross_venue_reservation_recovery_decisions
order by execution_group_id, observed_at desc;
