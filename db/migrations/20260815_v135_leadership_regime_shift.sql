create schema if not exists veto;

create table if not exists veto.cross_venue_leadership_regime_assessments (
  id bigserial primary key,
  assessed_at timestamptz not null default now(),
  event_type text,
  symbol text not null,
  exchange text not null,
  state text not null check (state in ('STABLE','DECAYING','SHIFTED','INSUFFICIENT')),
  baseline_n integer not null,
  recent_n integer not null,
  recent_leader_score numeric not null,
  recent_lagger_score numeric not null,
  confidence_retention numeric not null,
  trusted_prior_weight numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_venue_leadership_regime_symbol_time_idx
  on veto.cross_venue_leadership_regime_assessments(symbol, exchange, assessed_at desc);

create view veto.latest_cross_venue_leadership_regime as
select distinct on (symbol, exchange)
  *
from veto.cross_venue_leadership_regime_assessments
order by symbol, exchange, assessed_at desc;
