-- V164: canonical autonomy -> paper execution lineage.
--
-- V101 paper execution was originally keyed only to veto.decision_records.
-- The newer V161/V163 autonomous path is keyed to an immutable autonomy cycle
-- and exact Trade Admission timestamp. Do not fabricate a V100 decision_id to
-- bridge these systems. Instead, allow a paper intent to originate from exactly
-- one canonical source: a structured decision OR an autonomy cycle.
--
-- This migration adds no LIVE mode, exchange transport or trading credential
-- authority. It only makes existing PAPER/SHADOW records auditable end-to-end.

begin;

alter table veto.paper_execution_intents
  alter column decision_id drop not null,
  add column if not exists autonomy_cycle_id uuid references veto.bot_autonomy_cycles(autonomy_cycle_id) on delete restrict,
  add column if not exists allocation_id uuid references veto.capital_allocation_assessments(allocation_id) on delete restrict,
  add column if not exists execution_plan_id uuid references veto.execution_plans(execution_plan_id) on delete restrict,
  add column if not exists source_admission_event_ts timestamptz;

-- Existing V101 rows remain valid because they carry decision_id. New autonomy
-- intents carry autonomy_cycle_id and deliberately leave decision_id null.
do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='veto.paper_execution_intents'::regclass
      and conname='paper_execution_intents_one_source_ck'
  ) then
    alter table veto.paper_execution_intents
      add constraint paper_execution_intents_one_source_ck
      check (num_nonnulls(decision_id, autonomy_cycle_id) = 1);
  end if;
end
$constraint$;

create unique index if not exists paper_execution_intents_autonomy_source_uq
  on veto.paper_execution_intents(autonomy_cycle_id,mode,control_version)
  where autonomy_cycle_id is not null;

create index if not exists paper_execution_intents_allocation_idx
  on veto.paper_execution_intents(allocation_id,created_at desc)
  where allocation_id is not null;

create index if not exists paper_execution_intents_execution_plan_idx
  on veto.paper_execution_intents(execution_plan_id,created_at desc)
  where execution_plan_id is not null;

create index if not exists paper_execution_intents_admission_idx
  on veto.paper_execution_intents(source_admission_event_ts,created_at desc)
  where source_admission_event_ts is not null;

-- The runtime role is optional across environments. When it exists, grant only
-- the minimum read/write surface required for modeled PAPER execution.
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.paper_execution_intents to veto_intelligence_runtime;
    grant select,insert on veto.paper_execution_fills to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.paper_execution_intents;
    create policy runtime_all on veto.paper_execution_intents
      for all to veto_intelligence_runtime using (true) with check (true);
    drop policy if exists runtime_all on veto.paper_execution_fills;
    create policy runtime_all on veto.paper_execution_fills
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on column veto.paper_execution_intents.autonomy_cycle_id is
  'Immutable V161 autonomy cycle that originated this PAPER/SHADOW intent. Mutually exclusive with decision_id.';
comment on column veto.paper_execution_intents.allocation_id is
  'Exact V163 capital-allocation assessment used by the autonomous paper gate.';
comment on column veto.paper_execution_intents.execution_plan_id is
  'Exact V163 venue-routing plan used by the autonomous paper gate.';
comment on column veto.paper_execution_intents.source_admission_event_ts is
  'Exact Trade Admission event timestamp shared by autonomy, allocation and routing lineage.';

commit;
