create schema if not exists veto;

create table if not exists veto.price_discovery_graph_assessments (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null,
  symbol text not null,
  state text not null check (state in ('CLEAR','WATCH','FRAGMENTED','INSUFFICIENT')),
  dominant_leader text,
  leader_score numeric not null,
  leader_margin numeric not null,
  reason text not null,
  calculation_version text not null default 'v1'
);

create table if not exists veto.price_discovery_graph_edges (
  id bigserial primary key,
  assessment_id bigint not null references veto.price_discovery_graph_assessments(id) on delete cascade,
  source_exchange text not null,
  target_exchange text not null,
  lag_steps integer not null,
  forward_correlation numeric not null,
  reverse_correlation numeric not null,
  strength numeric not null,
  confidence numeric not null
);

create index if not exists price_discovery_graph_symbol_event_time_idx
  on veto.price_discovery_graph_assessments(symbol, event_type, observed_at desc);

create index if not exists price_discovery_graph_edges_assessment_idx
  on veto.price_discovery_graph_edges(assessment_id);

create view veto.latest_price_discovery_graph as
select distinct on (symbol, event_type)
  *
from veto.price_discovery_graph_assessments
order by symbol, event_type, observed_at desc;
