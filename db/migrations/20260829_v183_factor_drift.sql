-- V183: advisory factor-drift assessments over fixed, non-overlapping PAPER windows.
--
-- Drift evidence can recommend WATCH / QUARANTINE_CANDIDATE, but cannot mutate
-- model weights, disable a factor, promote a strategy or authorize execution.

begin;

create table if not exists veto.decision_factor_drift_assessments (
  assessment_key text primary key,
  factor text not null,
  market_regime text not null,
  strategy_id text not null,
  state text not null check(state in (
    'STABLE','WATCH','QUARANTINE_CANDIDATE','INSUFFICIENT'
  )),
  baseline_n integer not null check(baseline_n >= 0),
  recent_n integer not null check(recent_n >= 0),
  baseline_first_cycle_id uuid not null references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  baseline_last_cycle_id uuid not null references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  recent_first_cycle_id uuid not null references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  recent_last_cycle_id uuid not null references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  baseline_started_at timestamptz not null,
  baseline_ended_at timestamptz not null,
  recent_started_at timestamptz not null,
  recent_ended_at timestamptz not null,
  directional_accuracy_change numeric not null,
  aligned_edge_change_bps numeric not null,
  adverse_edge_change_bps numeric not null,
  baseline_health text not null check(baseline_health in ('EDGE_CREATING','NEUTRAL','EDGE_DESTROYING','INSUFFICIENT')),
  recent_health text not null check(recent_health in ('EDGE_CREATING','NEUTRAL','EDGE_DESTROYING','INSUFFICIENT')),
  reason_codes text[] not null default '{}',
  grants_weight_mutation_authority boolean not null default false
    check(not grants_weight_mutation_authority),
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  methodology_version text not null default 'factor-drift-v2-advisory',
  assessed_at timestamptz not null default now(),
  check(baseline_started_at <= baseline_ended_at),
  check(baseline_ended_at <= recent_started_at),
  check(recent_started_at <= recent_ended_at)
);

create index if not exists decision_factor_drift_state_idx
  on veto.decision_factor_drift_assessments(state,assessed_at desc);
create index if not exists decision_factor_drift_segment_idx
  on veto.decision_factor_drift_assessments(strategy_id,market_regime,factor,assessed_at desc);

alter table veto.decision_factor_drift_assessments enable row level security;
revoke all on veto.decision_factor_drift_assessments from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.decision_factor_drift_assessments
      to veto_intelligence_runtime;
    drop policy if exists runtime_read_insert on veto.decision_factor_drift_assessments;
    create policy runtime_read_insert on veto.decision_factor_drift_assessments
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.decision_factor_drift_assessments is
  'Append-only advisory drift evidence comparing fixed non-overlapping PAPER factor windows.';
comment on column veto.decision_factor_drift_assessments.grants_weight_mutation_authority is
  'Hard false invariant: drift evidence cannot reweight or disable model factors.';
comment on column veto.decision_factor_drift_assessments.grants_execution_authority is
  'Hard false invariant: drift evidence cannot authorize trading.';

commit;
