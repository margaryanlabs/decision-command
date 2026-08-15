create schema if not exists veto;

create table if not exists veto.price_discovery_graph_shifts (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null,
  symbol text not null,
  state text not null check (state in ('STABLE','DECAYING','SHIFTED','INSUFFICIENT')),
  baseline_leader text,
  current_leader text,
  leader_score_retention numeric not null,
  edge_overlap numeric not null,
  trust_multiplier numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists price_discovery_graph_shifts_symbol_event_time_idx
  on veto.price_discovery_graph_shifts(symbol, event_type, observed_at desc);

create view veto.latest_price_discovery_graph_shift as
select distinct on (symbol, event_type)
  *
from veto.price_discovery_graph_shifts
order by symbol, event_type, observed_at desc;
