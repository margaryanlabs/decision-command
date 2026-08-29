-- V167: autonomous PAPER evidence closed-loop.
--
-- This is deliberately NOT the official Proof-of-Edge pipeline. Official proof
-- remains based on matured admission replay / walk-forward evidence. V167 links
-- an immutable autonomy cycle to its PAPER execution and observed market outcome
-- so execution/thesis diagnostics can improve without promoting a model from
-- simulated fills.

begin;

alter table veto.execution_outcomes
  add column if not exists signed_post_fill_return_bps numeric;

create table if not exists veto.autonomy_execution_traces (
  trace_id uuid primary key default gen_random_uuid(),
  autonomy_cycle_id uuid not null references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  allocation_id uuid references veto.capital_allocation_assessments(allocation_id) on delete restrict,
  execution_plan_id uuid references veto.execution_plans(execution_plan_id) on delete restrict,
  paper_intent_id uuid references veto.paper_execution_intents(intent_id) on delete restrict,
  paper_fill_id uuid references veto.paper_execution_fills(fill_id) on delete restrict,
  execution_outcome_id uuid references veto.execution_outcomes(outcome_id) on delete restrict,
  source_admission_event_ts timestamptz not null,
  symbol text not null,
  direction text not null check(direction in ('LONG','SHORT')),
  mode text not null check(mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT')),
  strategy_id text,
  strategy_family text,
  market_regime text not null default 'UNKNOWN',
  evidence_class text not null default 'PAPER_EXECUTION_EVIDENCE'
    check(evidence_class='PAPER_EXECUTION_EVIDENCE'),
  observation_horizon_seconds integer,
  admission_score numeric,
  admission_confidence numeric,
  expected_edge_bps numeric,
  approved_notional_usd numeric,
  predicted_execution_cost_bps numeric,
  modeled_execution_cost_bps numeric,
  signed_post_fill_return_bps numeric,
  execution_surprise_bps numeric,
  forecast_error_bps numeric,
  paper_net_edge_bps numeric,
  dominant_loss_stage text not null default 'UNRESOLVED',
  sample_authority text not null default 'RESEARCH_ONLY'
    check(sample_authority in ('RESEARCH_ONLY','INSUFFICIENT_HISTORY','OBSERVED_PAPER_SAMPLE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  methodology_version text not null default 'autonomy-closed-loop-v1',
  unique(autonomy_cycle_id,methodology_version)
);

create index if not exists autonomy_execution_traces_strategy_idx
  on veto.autonomy_execution_traces(mode,strategy_id,market_regime,observation_horizon_seconds,updated_at desc);
create index if not exists autonomy_execution_traces_symbol_idx
  on veto.autonomy_execution_traces(symbol,updated_at desc);

create table if not exists veto.autonomy_paper_performance (
  segment_key text primary key,
  mode text not null check(mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT')),
  strategy_id text not null,
  strategy_family text,
  market_regime text not null,
  observation_horizon_seconds integer not null check(observation_horizon_seconds > 0),
  n integer not null check(n >= 0),
  mean_expected_edge_bps numeric,
  mean_predicted_cost_bps numeric,
  mean_modeled_cost_bps numeric,
  mean_signed_post_fill_return_bps numeric,
  mean_paper_net_edge_bps numeric,
  positive_net_edge_rate numeric check(positive_net_edge_rate is null or (positive_net_edge_rate between 0 and 1)),
  sample_status text not null check(sample_status in ('INSUFFICIENT_HISTORY','OBSERVED_PAPER_SAMPLE')),
  computed_at timestamptz not null default now(),
  evidence_class text not null default 'PAPER_EXECUTION_EVIDENCE'
    check(evidence_class='PAPER_EXECUTION_EVIDENCE'),
  grants_execution_authority boolean not null default false check(grants_execution_authority=false),
  methodology_version text not null default 'autonomy-paper-performance-v1'
);

alter table veto.autonomy_execution_traces enable row level security;
alter table veto.autonomy_paper_performance enable row level security;
revoke all on veto.autonomy_execution_traces from anon,authenticated;
revoke all on veto.autonomy_paper_performance from anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.autonomy_execution_traces to veto_intelligence_runtime;
    grant select,insert,update on veto.autonomy_paper_performance to veto_intelligence_runtime;
    grant update(signed_post_fill_return_bps) on veto.execution_outcomes to veto_intelligence_runtime;

    drop policy if exists runtime_all on veto.autonomy_execution_traces;
    create policy runtime_all on veto.autonomy_execution_traces
      for all to veto_intelligence_runtime using (true) with check (true);
    drop policy if exists runtime_all on veto.autonomy_paper_performance;
    create policy runtime_all on veto.autonomy_paper_performance
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.autonomy_execution_traces is
  'Autonomous PAPER execution/market evidence. Research-only and explicitly separate from official Proof-of-Edge qualification.';
comment on table veto.autonomy_paper_performance is
  'Sample-gated PAPER performance diagnostics by mode/strategy/regime/horizon. Never grants execution or promotion authority.';
comment on column veto.execution_outcomes.signed_post_fill_return_bps is
  'Direction-aware observed market return after the modeled PAPER fill. Not live PnL and not official Proof-of-Edge.';

commit;
