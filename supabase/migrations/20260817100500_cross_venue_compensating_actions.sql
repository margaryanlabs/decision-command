create table if not exists veto.cross_venue_compensating_action_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  symbol text not null,
  target_notional numeric not null check (target_notional >= 0),
  actual_notional numeric not null check (actual_notional >= 0),
  overfill_notional numeric not null check (overfill_notional >= 0),
  planned_reduce_notional numeric not null check (planned_reduce_notional >= 0),
  action text not null check (action in ('CANCEL','KEEP','REDUCE_ONLY','HOLD','BLOCK')),
  instructions jsonb not null default '[]'::jsonb,
  provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_venue_compensating_latest
  on veto.cross_venue_compensating_action_decisions(execution_group_id, observed_at desc);

create or replace view veto.cross_venue_compensating_action_latest as
select distinct on (execution_group_id) *
from veto.cross_venue_compensating_action_decisions
order by execution_group_id, observed_at desc;
