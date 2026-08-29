-- V188: per-decision evidence passport.
--
-- The passport binds immutable pre-decision lineage to later closed-loop outcome
-- references without rewriting what was known at decision time. It is not a
-- profitability certificate and carries no execution/model-promotion authority.

begin;

create table if not exists veto.decision_evidence_passports (
  passport_key text primary key,
  decision_id uuid not null references veto.decision_records(decision_id) on delete cascade,
  decision_version integer not null check(decision_version > 0),
  user_id uuid references auth.users(id) on delete cascade,
  state text not null check(state in (
    'PRE_DECISION_ONLY','PARTIAL_CLOSED_LOOP','OUTCOME_OBSERVED'
  )),
  model_version text not null,
  feature_snapshot_reference text not null,
  decision_created_at timestamptz not null,
  trace_id uuid references veto.decision_execution_traces(trace_id) on delete set null,
  market_outcome_id uuid references veto.decision_outcomes(outcome_id) on delete set null,
  predecision_evidence_locked boolean not null default true
    check(predecision_evidence_locked),
  outcome_separated_from_predecision boolean not null default true
    check(outcome_separated_from_predecision),
  closed_loop_complete boolean not null default false,
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  grants_model_promotion_authority boolean not null default false
    check(not grants_model_promotion_authority),
  proves_profitability boolean not null default false
    check(not proves_profitability),
  methodology_version text not null default 'decision-evidence-passport-v1',
  created_at timestamptz not null default now()
);

create index if not exists decision_evidence_passports_decision_idx
  on veto.decision_evidence_passports(decision_id, created_at desc);
create index if not exists decision_evidence_passports_state_idx
  on veto.decision_evidence_passports(state, created_at desc);
create index if not exists decision_evidence_passports_user_idx
  on veto.decision_evidence_passports(user_id, created_at desc)
  where user_id is not null;

alter table veto.decision_evidence_passports enable row level security;
revoke all on veto.decision_evidence_passports from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.decision_evidence_passports to veto_intelligence_runtime;
    drop policy if exists runtime_read_insert on veto.decision_evidence_passports;
    create policy runtime_read_insert on veto.decision_evidence_passports
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.decision_evidence_passports is
  'Append-only audit identity linking the evidence frozen at decision time to later closed-loop references. No retrospective proof claim is implied.';
comment on column veto.decision_evidence_passports.proves_profitability is
  'Hard false invariant: a single decision passport never proves strategy/model profitability.';
comment on column veto.decision_evidence_passports.grants_execution_authority is
  'Hard false invariant: passport evidence cannot enable or perform execution.';
comment on column veto.decision_evidence_passports.grants_model_promotion_authority is
  'Hard false invariant: passport evidence cannot promote a model.';

commit;
