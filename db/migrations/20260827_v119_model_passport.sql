-- V119: Institutional Trust / Model Passport.
-- Audit/read layer only. It cannot promote models or enable execution.

create table if not exists veto.model_passports (
  passport_id uuid primary key default gen_random_uuid(),
  model_version text not null,
  generated_at timestamptz not null default now(),
  trust_state text not null check(trust_state in ('RESEARCH','PILOT_READY','INSTITUTIONAL_REVIEW_READY')),
  proof_status text not null check(proof_status in ('INSUFFICIENT_SAMPLE','INSUFFICIENT_REGIME_COVERAGE','NOT_QUALIFIED','VERIFIED_TRACK_RECORD')),
  decision_quality_score numeric,
  verified_decisions integer not null default 0,
  evidence_coverage_score numeric,
  regimes_observed integer not null default 0,
  known_weaknesses jsonb not null default '[]'::jsonb,
  data_dependencies jsonb not null default '[]'::jsonb,
  shadow_challengers jsonb not null default '[]'::jsonb,
  component_scores jsonb not null default '{}'::jsonb,
  governance_snapshot jsonb not null default '{}'::jsonb,
  methodology_version text not null default 'model-passport-v1'
);

create index if not exists model_passports_version_time_idx
  on veto.model_passports(model_version,generated_at desc);

create or replace view veto.model_passport_latest as
select distinct on (model_version)
  passport_id,model_version,generated_at,trust_state,proof_status,
  decision_quality_score,verified_decisions,evidence_coverage_score,
  regimes_observed,known_weaknesses,data_dependencies,shadow_challengers,
  component_scores,governance_snapshot,methodology_version
from veto.model_passports
order by model_version,generated_at desc;

alter table veto.model_passports enable row level security;
revoke all on veto.model_passports from anon,authenticated;
revoke all on veto.model_passport_latest from anon,authenticated;

comment on table veto.model_passports is
  'Versioned institutional model passport summarizing verified evidence, limitations and governance. No promotion authority.';
