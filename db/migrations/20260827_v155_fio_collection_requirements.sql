-- V155: Financial Intelligence Officer collection discipline.
-- Requirements must expose whether the officer has fresh evidence or a real collection gap.
-- No missing family is silently treated as negative evidence.

alter table veto.intelligence_requirements
  add column if not exists collection_note text,
  add column if not exists fresh_evidence_count integer not null default 0,
  add column if not exists observed_families text[] not null default '{}',
  add column if not exists last_evaluated_at timestamptz;

alter table veto.intelligence_requirements
  drop constraint if exists intelligence_requirements_fresh_evidence_count_check;
alter table veto.intelligence_requirements
  add constraint intelligence_requirements_fresh_evidence_count_check
  check(fresh_evidence_count >= 0);

create index if not exists intelligence_requirements_collection_idx
  on veto.intelligence_requirements(mission_id,status,last_evaluated_at desc);

comment on column veto.intelligence_requirements.collection_note is
  'Explicit FIO collection state. BLOCKED means the required family is unavailable to the configured collectors; OPEN means supported but not yet sufficiently observed.';
comment on column veto.intelligence_requirements.fresh_evidence_count is
  'Count of currently effective evidence items matching the requirement evidence families; stale evidence is excluded.';
