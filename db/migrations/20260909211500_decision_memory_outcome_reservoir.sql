-- Internal, compact outcome reservoir for VETO Decision Memory.
--
-- This table is populated only from persisted VETO trade-admission evidence after the
-- 5-minute outcome horizon has matured. It is intentionally private to the VETO runtime:
-- browser roles cannot read or mutate it, and every row is descriptive-only with no
-- decision, risk, or execution authority.

begin;

create table if not exists veto.decision_memory_outcome_states (
  source_signal_id uuid primary key,
  symbol text not null,
  event_ts timestamptz not null,
  outcome_available_at timestamptz not null check (outcome_available_at > event_ts),
  decision text not null check (decision in ('WAIT','VETO')),
  direction text not null check (direction in ('LONG','SHORT')),
  model_version text not null,
  feature_schema_version text not null,
  canonical_regime text not null,
  factors jsonb not null check (jsonb_typeof(factors) = 'object'),
  entry_price double precision not null check (entry_price > 0),
  exit_price double precision not null check (exit_price > 0),
  signed_outcome_bps double precision not null,
  mfe_bps double precision not null check (mfe_bps >= 0),
  mae_bps double precision not null check (mae_bps >= 0),
  outcome_horizon text not null default '5m' check (outcome_horizon = '5m'),
  calculation_version text not null,
  source_feature_snapshot text not null,
  lineage_reference text not null,
  semantic_scope text not null default 'DESCRIPTIVE_ONLY'
    check (semantic_scope = 'DESCRIPTIVE_ONLY'),
  grants_decision_authority boolean not null default false
    check (not grants_decision_authority),
  grants_risk_authority boolean not null default false
    check (not grants_risk_authority),
  grants_execution_authority boolean not null default false
    check (not grants_execution_authority),
  created_at timestamptz not null default now()
);

create index if not exists decision_memory_outcome_states_lookup_idx
  on veto.decision_memory_outcome_states(
    symbol,direction,decision,model_version,feature_schema_version,event_ts desc
  );

create index if not exists decision_memory_outcome_states_symbol_time_idx
  on veto.decision_memory_outcome_states(symbol,event_ts desc);

alter table veto.decision_memory_outcome_states enable row level security;
revoke all on veto.decision_memory_outcome_states from public, anon, authenticated;

-- Prepare the public read model for the reservoir-backed methodology. Existing
-- methodologies remain accepted for historical rows already published.
alter table public.veto_decision_memory
  drop constraint if exists veto_decision_memory_similarity_methodology_version_check;

alter table public.veto_decision_memory
  add constraint veto_decision_memory_similarity_methodology_version_check
  check (similarity_methodology_version in (
    'regime-similarity-v2',
    'admission-replay-similarity-v1',
    'admission-signal-hourly-similarity-v2',
    'admission-outcome-reservoir-similarity-v3'
  ));

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.decision_memory_outcome_states to veto_intelligence_runtime;

    drop policy if exists decision_memory_outcome_states_runtime_read
      on veto.decision_memory_outcome_states;
    execute 'create policy decision_memory_outcome_states_runtime_read
      on veto.decision_memory_outcome_states for select
      to veto_intelligence_runtime
      using (semantic_scope = ''DESCRIPTIVE_ONLY''
        and grants_decision_authority = false
        and grants_risk_authority = false
        and grants_execution_authority = false)';

    drop policy if exists decision_memory_outcome_states_runtime_insert
      on veto.decision_memory_outcome_states;
    execute 'create policy decision_memory_outcome_states_runtime_insert
      on veto.decision_memory_outcome_states for insert
      to veto_intelligence_runtime
      with check (semantic_scope = ''DESCRIPTIVE_ONLY''
        and grants_decision_authority = false
        and grants_risk_authority = false
        and grants_execution_authority = false)';
  end if;
end
$runtime_access$;

comment on table veto.decision_memory_outcome_states is
  'Private compact reservoir of matured trade-admission states with measured 5-minute outcomes for descriptive Decision Memory similarity. Never grants decision, risk, or execution authority.';
comment on column veto.decision_memory_outcome_states.source_signal_id is
  'Immutable source veto.signal_observations id for exact evidence lineage.';
comment on column veto.decision_memory_outcome_states.lineage_reference is
  'Opaque deterministic fingerprint of source admission evidence and measured outcome lineage.';

commit;
