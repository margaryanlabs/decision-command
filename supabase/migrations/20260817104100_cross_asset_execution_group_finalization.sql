create table if not exists veto.cross_venue_execution_group_closures (
  execution_group_id text primary key,
  finalized_at timestamptz not null default now(),
  closure_hash text not null unique,
  target_exposure numeric not null,
  account_exposure numeric not null,
  total_notional numeric not null,
  total_fees numeric not null,
  total_realized_pnl numeric not null,
  account_provenance_hash text not null,
  fill_provenance jsonb not null default '[]'::jsonb,
  terminal_state text not null default 'FINALIZED' check (terminal_state = 'FINALIZED')
);

create table if not exists veto.cross_venue_execution_group_late_events (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  execution_group_id text not null,
  event_id text not null,
  event_type text not null,
  event_provenance_hash text,
  disposition text not null check (disposition in ('IGNORED_TERMINAL','REJECTED_WRONG_GROUP')),
  reason text not null
);

create index if not exists idx_cross_venue_execution_group_late_events_group
  on veto.cross_venue_execution_group_late_events(execution_group_id, observed_at desc);
