-- V165: autonomous PAPER lifecycle, reconciliation and observed outcome lineage.
--
-- This extends the existing V101/V115 execution tables. It does not create a
-- second execution ledger and it does not add exchange/live-order authority.
-- Modeled PAPER execution is explicitly separated from observed venue execution
-- so execution-learning cannot train venue quality on VETO's own simulation.

begin;

alter table veto.execution_outcomes
  add column if not exists autonomy_cycle_id uuid references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  add column if not exists paper_intent_id uuid references veto.paper_execution_intents(intent_id) on delete restrict,
  add column if not exists paper_fill_id uuid references veto.paper_execution_fills(fill_id) on delete restrict,
  add column if not exists source_admission_event_ts timestamptz,
  add column if not exists outcome_scope text not null default 'VENUE_OBSERVED',
  add column if not exists observation_horizon_seconds integer;

do $scope_constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='veto.execution_outcomes'::regclass
      and conname='execution_outcomes_scope_ck'
  ) then
    alter table veto.execution_outcomes
      add constraint execution_outcomes_scope_ck
      check (outcome_scope in ('VENUE_OBSERVED','PAPER_MODELED'));
  end if;
end
$scope_constraint$;

do $paper_scope_constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='veto.execution_outcomes'::regclass
      and conname='execution_outcomes_paper_lineage_ck'
  ) then
    alter table veto.execution_outcomes
      add constraint execution_outcomes_paper_lineage_ck
      check (
        outcome_scope <> 'PAPER_MODELED'
        or (
          autonomy_cycle_id is not null
          and paper_intent_id is not null
          and paper_fill_id is not null
          and source_admission_event_ts is not null
          and observation_horizon_seconds is not null
          and observation_horizon_seconds > 0
        )
      );
  end if;
end
$paper_scope_constraint$;

create unique index if not exists execution_outcomes_paper_fill_uq
  on veto.execution_outcomes(paper_fill_id,methodology_version)
  where paper_fill_id is not null;

create index if not exists execution_outcomes_autonomy_idx
  on veto.execution_outcomes(autonomy_cycle_id,observed_at desc)
  where autonomy_cycle_id is not null;

create table if not exists veto.paper_execution_lifecycle_events (
  event_id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  fill_id uuid references veto.paper_execution_fills(fill_id) on delete restrict,
  sequence integer not null check(sequence > 0),
  state text not null check(state in ('INTENT_ACCEPTED','MODELED_FILLED','OUTCOME_OBSERVED','RECONCILIATION_FAILED')),
  observed_at timestamptz not null,
  detail jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'paper-lifecycle-v1',
  created_at timestamptz not null default now(),
  unique(intent_id,sequence,methodology_version)
);

create index if not exists paper_execution_lifecycle_intent_idx
  on veto.paper_execution_lifecycle_events(intent_id,sequence);

create table if not exists veto.paper_execution_reconciliation_findings (
  finding_id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references veto.paper_execution_intents(intent_id) on delete restrict,
  fill_id uuid references veto.paper_execution_fills(fill_id) on delete restrict,
  observed_at timestamptz not null default now(),
  state text not null check(state in ('OK','HALT')),
  code text not null,
  detail jsonb not null default '{}'::jsonb,
  fingerprint text not null unique,
  methodology_version text not null default 'paper-reconciliation-v1'
);

create index if not exists paper_execution_reconciliation_intent_idx
  on veto.paper_execution_reconciliation_findings(intent_id,observed_at desc);

alter table veto.paper_execution_lifecycle_events enable row level security;
alter table veto.paper_execution_reconciliation_findings enable row level security;
revoke all on veto.paper_execution_lifecycle_events from anon,authenticated;
revoke all on veto.paper_execution_reconciliation_findings from anon,authenticated;

-- If the dedicated runtime role exists, grant only the surfaces needed for this
-- PAPER-only audit loop. Browser roles remain denied.
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.execution_outcomes to veto_intelligence_runtime;
    grant select,insert on veto.paper_execution_lifecycle_events to veto_intelligence_runtime;
    grant select,insert on veto.paper_execution_reconciliation_findings to veto_intelligence_runtime;

    drop policy if exists runtime_all on veto.paper_execution_lifecycle_events;
    create policy runtime_all on veto.paper_execution_lifecycle_events
      for all to veto_intelligence_runtime using (true) with check (true);

    drop policy if exists runtime_all on veto.paper_execution_reconciliation_findings;
    create policy runtime_all on veto.paper_execution_reconciliation_findings
      for all to veto_intelligence_runtime using (true) with check (true);

    -- V115 had RLS enabled but intentionally did not grant browser/runtime access.
    -- Add a narrow runtime policy so this service can append research outcomes.
    drop policy if exists runtime_insert_read on veto.execution_outcomes;
    create policy runtime_insert_read on veto.execution_outcomes
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on column veto.execution_outcomes.outcome_scope is
  'VENUE_OBSERVED is eligible for venue-learning. PAPER_MODELED is simulated execution plus observed post-fill market movement and must not train venue quality.';
comment on table veto.paper_execution_lifecycle_events is
  'Append-only lifecycle of autonomous VETO PAPER execution. No live exchange state is represented.';
comment on table veto.paper_execution_reconciliation_findings is
  'Fail-closed consistency checks over V101/V164 PAPER intent/fill lineage.';

commit;
