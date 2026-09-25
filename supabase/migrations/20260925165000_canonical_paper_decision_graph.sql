-- Link paper execution intents to the canonical immutable decision graph without
-- changing the existing mutually-exclusive source semantics of decision_id vs
-- autonomy_cycle_id.

alter table veto.paper_execution_intents
  add column if not exists canonical_decision_id uuid
    references veto.decision_records(decision_id) on delete restrict;

create index if not exists paper_execution_intents_canonical_decision_idx
  on veto.paper_execution_intents(canonical_decision_id)
  where canonical_decision_id is not null;

comment on column veto.paper_execution_intents.canonical_decision_id is
  'Canonical immutable decision record generated from a READY autonomy plan. This is lineage only and does not grant live execution authority.';
