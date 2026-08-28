-- V163: runtime lineage for capital allocation -> execution planning.
-- Adds deterministic source linkage without granting order authority.

alter table veto.capital_allocation_assessments
  add column if not exists source_admission_event_ts timestamptz;

alter table veto.execution_plans
  add column if not exists source_admission_event_ts timestamptz,
  add column if not exists allocation_id uuid references veto.capital_allocation_assessments(allocation_id) on delete set null;

create unique index if not exists capital_allocation_source_admission_uq
  on veto.capital_allocation_assessments(instrument_id,source_admission_event_ts,methodology_version)
  where source_admission_event_ts is not null;

create unique index if not exists execution_plan_source_admission_uq
  on veto.execution_plans(instrument_id,source_admission_event_ts,methodology_version)
  where source_admission_event_ts is not null;

create index if not exists execution_plans_allocation_idx
  on veto.execution_plans(allocation_id,created_at desc)
  where allocation_id is not null;

comment on column veto.capital_allocation_assessments.source_admission_event_ts is
  'Exact Trade Admission event that caused this runtime capacity assessment; used for idempotency and evidence lineage.';
comment on column veto.execution_plans.source_admission_event_ts is
  'Exact Trade Admission event that caused this execution-routing plan.';
comment on column veto.execution_plans.allocation_id is
  'Capital-allocation assessment that bounded requested execution notional. No execution authority is implied.';
