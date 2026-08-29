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
    check(sample_authority='RESEARCH_ONLY'),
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

-- Event-driven production path. V165 emits OUTCOME_OBSERVED only after a real
-- post-fill market snapshot exists. The trigger converts that event into a
-- research-only trace and refreshes its exact strategy/regime/horizon segment.
-- It never writes bot-control, proof, promotion, provider or order tables.
create or replace function veto.capture_autonomy_paper_evidence()
returns trigger
language plpgsql
security definer
set search_path=veto,public
as $function$
declare
  v_return numeric;
  v_horizon integer;
  v_outcome veto.execution_outcomes%rowtype;
  v_intent veto.paper_execution_intents%rowtype;
  v_cycle veto.bot_autonomy_cycles%rowtype;
  v_plan veto.execution_plans%rowtype;
  v_score numeric;
  v_confidence numeric;
  v_execution_surprise numeric;
  v_forecast_error numeric;
  v_paper_net numeric;
  v_stage text := 'UNRESOLVED';
  v_segment_key text;
  v_n integer;
begin
  if new.state <> 'OUTCOME_OBSERVED' or new.fill_id is null then
    return new;
  end if;

  -- Defensive parsing. A malformed audit event must not break the upstream
  -- PAPER lifecycle transaction; the Python backfill/repair path can revisit it.
  begin
    v_return := (new.detail->>'signed_post_fill_return_bps')::numeric;
    v_horizon := (new.detail->>'horizon_seconds')::integer;
  exception when others then
    return new;
  end;
  if v_horizon is null or v_horizon <= 0 or v_return is null then
    return new;
  end if;

  select * into v_intent
    from veto.paper_execution_intents
   where intent_id=new.intent_id
     and mode='PAPER' and gate_decision='ACCEPT'
     and autonomy_cycle_id is not null;
  if not found then return new; end if;

  select * into v_cycle
    from veto.bot_autonomy_cycles
   where autonomy_cycle_id=v_intent.autonomy_cycle_id
     and final_state='READY'
     and mode in ('ALGORITHMIC_PAPER','EXECUTION_AGENT');
  if not found then return new; end if;

  select * into v_plan
    from veto.execution_plans
   where execution_plan_id=v_intent.execution_plan_id
     and allocation_id=v_intent.allocation_id
     and source_admission_event_ts=v_intent.source_admission_event_ts;
  if not found then return new; end if;

  select * into v_outcome
    from veto.execution_outcomes
   where paper_fill_id=new.fill_id
     and autonomy_cycle_id=v_cycle.autonomy_cycle_id
     and paper_intent_id=v_intent.intent_id
     and execution_plan_id=v_plan.execution_plan_id
     and outcome_scope='PAPER_MODELED'
     and observation_horizon_seconds=v_horizon
   order by observed_at desc limit 1;
  if not found then return new; end if;

  update veto.execution_outcomes
     set signed_post_fill_return_bps=v_return
   where outcome_id=v_outcome.outcome_id
     and signed_post_fill_return_bps is null;

  begin
    v_score := nullif(v_cycle.input_snapshot->'admission'->>'score','')::numeric;
  exception when others then
    v_score := null;
  end;
  begin
    v_confidence := nullif(v_cycle.input_snapshot->'admission'->>'confidence','')::numeric;
  exception when others then
    v_confidence := null;
  end;

  v_execution_surprise := v_outcome.realized_cost_bps - v_plan.weighted_cost_bps;
  v_forecast_error := v_return - v_plan.expected_edge_bps;
  v_paper_net := v_return - v_outcome.realized_cost_bps;

  if v_plan.expected_edge_bps is not null and v_plan.expected_edge_bps <= 0 then
    v_stage := 'THESIS';
  end if;
  if v_execution_surprise is not null and v_execution_surprise > 0
     and (v_forecast_error is null or v_execution_surprise > abs(v_forecast_error)) then
    v_stage := 'EXECUTION';
  elsif v_forecast_error is not null and v_forecast_error < 0 then
    v_stage := 'MARKET_OUTCOME';
  elsif v_paper_net is not null and v_paper_net > 0 then
    v_stage := 'EDGE_PRESERVED';
  end if;

  insert into veto.autonomy_execution_traces(
    autonomy_cycle_id,allocation_id,execution_plan_id,paper_intent_id,paper_fill_id,
    execution_outcome_id,source_admission_event_ts,symbol,direction,mode,
    strategy_id,strategy_family,market_regime,evidence_class,
    observation_horizon_seconds,admission_score,admission_confidence,
    expected_edge_bps,approved_notional_usd,predicted_execution_cost_bps,
    modeled_execution_cost_bps,signed_post_fill_return_bps,execution_surprise_bps,
    forecast_error_bps,paper_net_edge_bps,dominant_loss_stage,sample_authority,
    updated_at,methodology_version)
  values(
    v_cycle.autonomy_cycle_id,v_intent.allocation_id,v_plan.execution_plan_id,
    v_intent.intent_id,new.fill_id,v_outcome.outcome_id,v_intent.source_admission_event_ts,
    v_cycle.symbol,v_cycle.direction,v_cycle.mode,v_cycle.selected_strategy_id,
    v_cycle.selected_strategy_family,v_outcome.market_regime,'PAPER_EXECUTION_EVIDENCE',
    v_horizon,v_score,v_confidence,v_plan.expected_edge_bps,v_intent.approved_notional_usd,
    v_plan.weighted_cost_bps,v_outcome.realized_cost_bps,v_return,v_execution_surprise,
    v_forecast_error,v_paper_net,v_stage,'RESEARCH_ONLY',now(),'autonomy-closed-loop-v1')
  on conflict(autonomy_cycle_id,methodology_version) do update set
    allocation_id=excluded.allocation_id,
    execution_plan_id=excluded.execution_plan_id,
    paper_intent_id=excluded.paper_intent_id,
    paper_fill_id=excluded.paper_fill_id,
    execution_outcome_id=excluded.execution_outcome_id,
    source_admission_event_ts=excluded.source_admission_event_ts,
    symbol=excluded.symbol,direction=excluded.direction,mode=excluded.mode,
    strategy_id=excluded.strategy_id,strategy_family=excluded.strategy_family,
    market_regime=excluded.market_regime,
    observation_horizon_seconds=excluded.observation_horizon_seconds,
    admission_score=excluded.admission_score,admission_confidence=excluded.admission_confidence,
    expected_edge_bps=excluded.expected_edge_bps,
    approved_notional_usd=excluded.approved_notional_usd,
    predicted_execution_cost_bps=excluded.predicted_execution_cost_bps,
    modeled_execution_cost_bps=excluded.modeled_execution_cost_bps,
    signed_post_fill_return_bps=excluded.signed_post_fill_return_bps,
    execution_surprise_bps=excluded.execution_surprise_bps,
    forecast_error_bps=excluded.forecast_error_bps,
    paper_net_edge_bps=excluded.paper_net_edge_bps,
    dominant_loss_stage=excluded.dominant_loss_stage,
    sample_authority='RESEARCH_ONLY',updated_at=now();

  -- Strategy can legitimately be absent for a trace; that trace stays auditable
  -- but cannot enter strategy-level performance aggregation.
  if v_cycle.selected_strategy_id is null then
    return new;
  end if;

  v_segment_key := encode(digest(
    v_cycle.mode || '|' || v_cycle.selected_strategy_id || '|' ||
    coalesce(v_cycle.selected_strategy_family,'') || '|' || v_outcome.market_regime || '|' ||
    v_horizon::text || '|autonomy-paper-performance-v1', 'sha256'), 'hex');

  select count(*)::integer into v_n
    from veto.autonomy_execution_traces t
   where t.mode=v_cycle.mode
     and t.strategy_id=v_cycle.selected_strategy_id
     and t.strategy_family is not distinct from v_cycle.selected_strategy_family
     and t.market_regime=v_outcome.market_regime
     and t.observation_horizon_seconds=v_horizon
     and t.evidence_class='PAPER_EXECUTION_EVIDENCE'
     and t.sample_authority='RESEARCH_ONLY';

  insert into veto.autonomy_paper_performance(
    segment_key,mode,strategy_id,strategy_family,market_regime,
    observation_horizon_seconds,n,mean_expected_edge_bps,mean_predicted_cost_bps,
    mean_modeled_cost_bps,mean_signed_post_fill_return_bps,mean_paper_net_edge_bps,
    positive_net_edge_rate,sample_status,computed_at,evidence_class,
    grants_execution_authority,methodology_version)
  select
    v_segment_key,v_cycle.mode,v_cycle.selected_strategy_id,v_cycle.selected_strategy_family,
    v_outcome.market_regime,v_horizon,count(*)::integer,
    avg(expected_edge_bps),avg(predicted_execution_cost_bps),avg(modeled_execution_cost_bps),
    avg(signed_post_fill_return_bps),avg(paper_net_edge_bps),
    avg(case when paper_net_edge_bps > 0 then 1.0 else 0.0 end),
    case when count(*) >= 40 then 'OBSERVED_PAPER_SAMPLE' else 'INSUFFICIENT_HISTORY' end,
    now(),'PAPER_EXECUTION_EVIDENCE',false,'autonomy-paper-performance-v1'
  from veto.autonomy_execution_traces t
  where t.mode=v_cycle.mode
    and t.strategy_id=v_cycle.selected_strategy_id
    and t.strategy_family is not distinct from v_cycle.selected_strategy_family
    and t.market_regime=v_outcome.market_regime
    and t.observation_horizon_seconds=v_horizon
    and t.evidence_class='PAPER_EXECUTION_EVIDENCE'
    and t.sample_authority='RESEARCH_ONLY'
  on conflict(segment_key) do update set
    strategy_family=excluded.strategy_family,n=excluded.n,
    mean_expected_edge_bps=excluded.mean_expected_edge_bps,
    mean_predicted_cost_bps=excluded.mean_predicted_cost_bps,
    mean_modeled_cost_bps=excluded.mean_modeled_cost_bps,
    mean_signed_post_fill_return_bps=excluded.mean_signed_post_fill_return_bps,
    mean_paper_net_edge_bps=excluded.mean_paper_net_edge_bps,
    positive_net_edge_rate=excluded.positive_net_edge_rate,
    sample_status=excluded.sample_status,computed_at=excluded.computed_at,
    evidence_class='PAPER_EXECUTION_EVIDENCE',grants_execution_authority=false,
    methodology_version='autonomy-paper-performance-v1';

  return new;
exception when others then
  -- Closed-loop diagnostics must never break PAPER lifecycle persistence or
  -- change execution authority. Backfill/repair can reconstruct the trace later.
  return new;
end
$function$;

drop trigger if exists capture_autonomy_paper_evidence_trg on veto.paper_execution_lifecycle_events;
create trigger capture_autonomy_paper_evidence_trg
after insert or update of detail,state on veto.paper_execution_lifecycle_events
for each row
when (new.state='OUTCOME_OBSERVED')
execute function veto.capture_autonomy_paper_evidence();

comment on function veto.capture_autonomy_paper_evidence() is
  'Event-driven research-only PAPER closed loop. Never writes Proof-of-Edge, promotion, bot-control or order authority.';
comment on table veto.autonomy_execution_traces is
  'Autonomous PAPER execution/market evidence. Research-only and explicitly separate from official Proof-of-Edge qualification.';
comment on table veto.autonomy_paper_performance is
  'Sample-gated PAPER performance diagnostics by mode/strategy/regime/horizon. Never grants execution or promotion authority.';
comment on column veto.execution_outcomes.signed_post_fill_return_bps is
  'Direction-aware observed market return after the modeled PAPER fill. Not live PnL and not official Proof-of-Edge.';

commit;
