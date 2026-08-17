create table if not exists veto.cross_venue_compensation_verification_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  verification_state text not null check (verification_state in ('RECOVERED','PENDING','HOLD','BLOCKED')),
  target_exposure numeric not null check (target_exposure >= 0),
  actual_exposure numeric not null check (actual_exposure >= 0),
  unresolved_action_ids jsonb not null default '[]'::jsonb,
  orphan_order_ids jsonb not null default '[]'::jsonb,
  action_statuses jsonb not null default '[]'::jsonb,
  account_position_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_venue_compensation_verification_latest
  on veto.cross_venue_compensation_verification_decisions(execution_group_id, observed_at desc);

create or replace view veto.cross_venue_compensation_verification_latest as
select distinct on (execution_group_id) *
from veto.cross_venue_compensation_verification_decisions
order by execution_group_id, observed_at desc;
