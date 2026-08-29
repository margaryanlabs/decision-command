-- V187: explicit decision thesis definitions + advisory thesis assessments.
--
-- A thesis describes conditions that must remain true for a decision. The guard
-- produces review evidence only. It never changes positions, Bot Control or
-- execution state.

begin;

create table if not exists veto.decision_thesis_definitions (
  thesis_id uuid primary key default gen_random_uuid(),
  decision_id uuid not null,
  thesis_version integer not null check(thesis_version > 0),
  conditions jsonb not null check(jsonb_typeof(conditions) = 'array'),
  condition_count integer not null check(condition_count > 0),
  source_class text not null default 'EXPLICIT_DECISION_THESIS'
    check(source_class = 'EXPLICIT_DECISION_THESIS'),
  locked boolean not null default true check(locked),
  grants_position_mutation_authority boolean not null default false
    check(not grants_position_mutation_authority),
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  created_at timestamptz not null default now(),
  created_by text not null,
  unique(decision_id, thesis_version)
);

create table if not exists veto.decision_thesis_assessments (
  assessment_key text primary key,
  thesis_id uuid not null references veto.decision_thesis_definitions(thesis_id),
  decision_id uuid not null,
  thesis_version integer not null,
  state text not null check(state in (
    'HOLD','REVIEW_REDUCE','REVIEW_EXIT','DATA_GAP'
  )),
  observed_conditions jsonb not null check(jsonb_typeof(observed_conditions) = 'object'),
  missing_condition_ids text[] not null default '{}',
  stale_condition_ids text[] not null default '{}',
  invalidated_condition_ids text[] not null default '{}',
  reason_codes text[] not null default '{}',
  maximum_age_seconds integer not null check(maximum_age_seconds > 0),
  assessed_at timestamptz not null,
  grants_position_mutation_authority boolean not null default false
    check(not grants_position_mutation_authority),
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  methodology_version text not null default 'decision-thesis-guard-v1',
  created_at timestamptz not null default now(),
  foreign key(decision_id, thesis_version)
    references veto.decision_thesis_definitions(decision_id, thesis_version)
);

create index if not exists decision_thesis_definitions_decision_idx
  on veto.decision_thesis_definitions(decision_id, thesis_version desc);
create index if not exists decision_thesis_assessments_decision_idx
  on veto.decision_thesis_assessments(decision_id, assessed_at desc);
create index if not exists decision_thesis_assessments_state_idx
  on veto.decision_thesis_assessments(state, assessed_at desc);

alter table veto.decision_thesis_definitions enable row level security;
alter table veto.decision_thesis_assessments enable row level security;
revoke all on veto.decision_thesis_definitions, veto.decision_thesis_assessments
  from public, anon, authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.decision_thesis_definitions to veto_intelligence_runtime;
    grant select,insert on veto.decision_thesis_assessments to veto_intelligence_runtime;
    drop policy if exists runtime_read_insert on veto.decision_thesis_definitions;
    create policy runtime_read_insert on veto.decision_thesis_definitions
      for all to veto_intelligence_runtime using (true) with check (true);
    drop policy if exists runtime_read_insert on veto.decision_thesis_assessments;
    create policy runtime_read_insert on veto.decision_thesis_assessments
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.decision_thesis_definitions is
  'Locked, explicit conditions for one decision thesis version. No inference from unrelated signals is permitted by this schema.';
comment on table veto.decision_thesis_assessments is
  'Immutable advisory evidence that a decision thesis holds, needs reduction/exit review, or has a data gap.';
comment on column veto.decision_thesis_assessments.grants_position_mutation_authority is
  'Hard false invariant: REVIEW_* never mutates a position.';
comment on column veto.decision_thesis_assessments.grants_execution_authority is
  'Hard false invariant: thesis evidence never submits or cancels orders.';

commit;
