-- V182: sample-gated factor attribution over research-only PAPER evidence.
--
-- This layer explains which Admission factors historically aligned with observed
-- post-fill PAPER outcomes. It cannot change factor weights or grant execution.

begin;

create table if not exists veto.decision_factor_performance (
  segment_key text primary key,
  factor text not null,
  market_regime text not null,
  strategy_id text not null,
  n integer not null check(n >= 0),
  mean_signed_contribution numeric,
  mean_realized_net_edge_bps numeric,
  aligned_edge_bps numeric,
  adverse_edge_bps numeric,
  directional_accuracy numeric check(directional_accuracy is null or (directional_accuracy >= 0 and directional_accuracy <= 1)),
  health text not null check(health in ('EDGE_CREATING','NEUTRAL','EDGE_DESTROYING','INSUFFICIENT')),
  evidence_class text not null default 'PAPER_EXECUTION_EVIDENCE'
    check(evidence_class='PAPER_EXECUTION_EVIDENCE'),
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  computed_at timestamptz not null default now(),
  methodology_version text not null default 'factor-attribution-v2-paper-research'
);

create index if not exists decision_factor_performance_health_idx
  on veto.decision_factor_performance(health,computed_at desc);
create index if not exists decision_factor_performance_strategy_idx
  on veto.decision_factor_performance(strategy_id,market_regime,factor);

alter table veto.decision_factor_performance enable row level security;
revoke all on veto.decision_factor_performance from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.decision_factor_performance
      to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.decision_factor_performance;
    create policy runtime_all on veto.decision_factor_performance
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.decision_factor_performance is
  'Research-only attribution of historical Admission factors to PAPER closed-loop outcomes; never factor-weight or execution authority.';
comment on column veto.decision_factor_performance.grants_execution_authority is
  'Hard false invariant: attribution evidence cannot authorize trading.';

commit;
