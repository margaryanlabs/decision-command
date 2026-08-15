create schema if not exists veto;

create table if not exists veto.cross_venue_lead_lag_assessments (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text,
  symbol text not null,
  exchange text not null,
  state text not null check (state in ('LEADER','ALIGNED','LAGGER','STALE','INSUFFICIENT')),
  lead_score numeric not null,
  lag_score numeric not null,
  best_lead_lag_steps integer not null,
  confidence numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_venue_lead_lag_symbol_time_idx
  on veto.cross_venue_lead_lag_assessments(symbol, observed_at desc);

create view veto.latest_cross_venue_lead_lag as
select distinct on (symbol, exchange)
  *
from veto.cross_venue_lead_lag_assessments
order by symbol, exchange, observed_at desc;
