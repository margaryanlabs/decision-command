-- V34 Persistent Venue Health
-- Private worker-only persistence for cross-venue quarantine/recovery memory.

create table if not exists veto.venue_health_state (
  venue text not null,
  symbol text not null,
  status text not null default 'HEALTHY',
  score double precision not null default 100,
  bad_streak integer not null default 0,
  good_streak integer not null default 0,
  failures bigint not null default 0,
  quarantines bigint not null default 0,
  reason text not null default '',
  updated_at timestamptz not null default now(),
  primary key (venue, symbol),
  constraint venue_health_status_check check (status in ('HEALTHY','QUARANTINED')),
  constraint venue_health_score_check check (score >= 0 and score <= 100),
  constraint venue_health_nonnegative_check check (bad_streak >= 0 and good_streak >= 0 and failures >= 0 and quarantines >= 0)
);

alter table veto.venue_health_state enable row level security;
revoke all on veto.venue_health_state from anon, authenticated;
create index if not exists idx_venue_health_state_status on veto.venue_health_state(status, updated_at desc);
