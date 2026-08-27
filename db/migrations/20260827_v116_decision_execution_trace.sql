-- V116: closed-loop trace from intelligence to realized market outcome.

create table if not exists veto.decision_execution_traces (
  trace_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null,
  intelligence_assessment_id uuid,
  allocation_assessment_id uuid,
  execution_plan_id uuid,
  execution_outcome_id uuid,
  market_outcome_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decision_state text not null,
  expected_edge_bps numeric,
  approved_notional_usd numeric,
  predicted_execution_cost_bps numeric,
  realized_execution_cost_bps numeric,
  forward_return_bps numeric,
  net_edge_bps numeric,
  edge_stage text not null default 'UNRESOLVED',
  methodology_version text not null default 'decision-execution-trace-v1',
  unique(decision_id)
);

create index if not exists decision_execution_traces_updated_idx
  on veto.decision_execution_traces(updated_at desc);
create index if not exists decision_execution_traces_stage_idx
  on veto.decision_execution_traces(edge_stage,updated_at desc);

create table if not exists veto.edge_attribution_events (
  attribution_id uuid primary key default gen_random_uuid(),
  trace_id uuid not null references veto.decision_execution_traces(trace_id) on delete cascade,
  observed_at timestamptz not null default now(),
  expected_edge_bps numeric,
  predicted_cost_bps numeric,
  realized_cost_bps numeric,
  forward_return_bps numeric,
  execution_surprise_bps numeric,
  forecast_error_bps numeric,
  realized_net_edge_bps numeric,
  dominant_loss_stage text not null,
  methodology_version text not null default 'edge-attribution-v1'
);

create index if not exists edge_attribution_events_trace_idx
  on veto.edge_attribution_events(trace_id,observed_at desc);

alter table veto.decision_execution_traces enable row level security;
alter table veto.edge_attribution_events enable row level security;
revoke all on veto.decision_execution_traces from anon, authenticated;
revoke all on veto.edge_attribution_events from anon, authenticated;

comment on table veto.decision_execution_traces is
  'Auditable closed-loop linkage from FIO/decision through sizing, routing, execution and market outcome.';
comment on table veto.edge_attribution_events is
  'Stage-level attribution of where expected edge was preserved or lost.';
