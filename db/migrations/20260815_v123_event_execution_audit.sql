create schema if not exists veto;

create table if not exists veto.event_execution_assessments (
  id bigserial primary key,
  recorded_at timestamptz not null default now(),
  session_id text,
  policy_id text,
  exchange text,
  symbol text,
  event_type text not null,
  action text not null,
  size_multiplier numeric not null,
  expected_gross_edge_bps numeric not null,
  stressed_round_trip_cost_bps numeric not null,
  gap_through_stop_bps numeric not null,
  effective_fill_probability numeric not null,
  stressed_net_edge_bps numeric not null,
  reasons jsonb not null default '[]'::jsonb,
  calculation_version text not null default 'event-execution-v1'
);

create index if not exists idx_event_execution_assessments_lookup
  on veto.event_execution_assessments (exchange, symbol, event_type, recorded_at desc);

create or replace view veto.latest_event_execution_assessment as
select distinct on (exchange, symbol, event_type)
  id, recorded_at, session_id, policy_id, exchange, symbol, event_type, action,
  size_multiplier, expected_gross_edge_bps, stressed_round_trip_cost_bps,
  gap_through_stop_bps, effective_fill_probability, stressed_net_edge_bps,
  reasons, calculation_version
from veto.event_execution_assessments
order by exchange, symbol, event_type, recorded_at desc, id desc;
