-- V102: VETO Financial Intelligence Officer (FIO)
-- Mission-driven, source-aware financial intelligence above the existing
-- decision firewall. This layer stores intelligence work products and their
-- lineage; it does not authorize execution and must never overwrite immutable
-- market decisions or outcomes.

create schema if not exists veto;

create table if not exists veto.intelligence_missions (
  mission_id uuid primary key default gen_random_uuid(),
  user_id uuid,
  organization_id uuid,
  target text not null,
  objective text not null,
  horizon text not null,
  priority text not null check (priority in (
    'CAPITAL_PRESERVATION','ASYMMETRIC_OPPORTUNITY','REGIME_CHANGE','THESIS_BREAK','UNKNOWN_UNKNOWN'
  )),
  capital_context jsonb not null default '{}'::jsonb,
  user_thesis text,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','PAUSED','COMPLETED','CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists intelligence_missions_target_idx
  on veto.intelligence_missions(target, created_at desc);

create table if not exists veto.intelligence_requirements (
  requirement_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  question text not null,
  evidence_families text[] not null,
  materiality numeric not null default 1 check (materiality between 0 and 1),
  status text not null default 'OPEN' check (status in ('OPEN','SATISFIED','BLOCKED','RETIRED')),
  created_at timestamptz not null default now()
);

create table if not exists veto.intelligence_hypotheses (
  hypothesis_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  statement text not null,
  expected_if_true text[] not null default '{}',
  expected_if_false text[] not null default '{}',
  prior numeric not null default 0.5 check (prior between 0 and 1),
  status text not null default 'UNSCORED' check (status in (
    'UNSCORED','SUPPORTED','CONTESTED','WEAKENING','REJECTED','UNRESOLVED'
  )),
  created_at timestamptz not null default now(),
  retired_at timestamptz
);

create index if not exists intelligence_hypotheses_mission_idx
  on veto.intelligence_hypotheses(mission_id, created_at);

create table if not exists veto.intelligence_evidence (
  evidence_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  family text not null,
  claim text not null,
  source text not null,
  source_reference text,
  provider_id text references veto.providers(provider_id),
  observed_at timestamptz not null,
  known_at timestamptz not null,
  ingested_at timestamptz not null default now(),
  polarity numeric not null check (polarity between -1 and 1),
  confidence numeric not null check (confidence between 0 and 1),
  reliability numeric not null check (reliability between 0 and 1),
  half_life_seconds numeric not null check (half_life_seconds > 0),
  provenance jsonb not null default '{}'::jsonb,
  rights_envelope jsonb not null default '{}'::jsonb,
  payload_hash text,
  unique(mission_id, source, source_reference, observed_at, claim)
);

create index if not exists intelligence_evidence_mission_time_idx
  on veto.intelligence_evidence(mission_id, observed_at desc);
create index if not exists intelligence_evidence_family_time_idx
  on veto.intelligence_evidence(family, observed_at desc);

create table if not exists veto.intelligence_evidence_edges (
  edge_id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references veto.intelligence_evidence(evidence_id) on delete cascade,
  hypothesis_id uuid not null references veto.intelligence_hypotheses(hypothesis_id) on delete cascade,
  relationship text not null check (relationship in ('SUPPORTS','CONTRADICTS','CONTEXT')),
  weight numeric not null default 1 check (weight between 0 and 1),
  created_at timestamptz not null default now(),
  unique(evidence_id, hypothesis_id, relationship)
);

create table if not exists veto.intelligence_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  generated_at timestamptz not null,
  model_version text not null,
  methodology_version text not null,
  overall_coverage numeric not null check (overall_coverage between 0 and 1),
  confidence numeric not null check (confidence between 0 and 1),
  warning_state text not null check (warning_state in (
    'NORMAL','WATCH','ANOMALY','BUILDING_PRESSURE','PRE_CRISIS','EVENT','AFTERMATH'
  )),
  decision_impact text not null check (decision_impact in (
    'NONE','LOWER_CONFIDENCE','WAIT','REDUCE','EXIT','VETO','RECONSIDER'
  )),
  fail_closed boolean not null default true,
  critical_findings jsonb not null default '[]'::jsonb,
  key_unknowns jsonb not null default '[]'::jsonb,
  hypothesis_assessments jsonb not null default '[]'::jsonb,
  red_team_case text,
  source_snapshot_ids text[] not null default '{}',
  decision_id uuid references veto.decision_records(decision_id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists intelligence_assessments_mission_time_idx
  on veto.intelligence_assessments(mission_id, generated_at desc);
create index if not exists intelligence_assessments_decision_idx
  on veto.intelligence_assessments(decision_id) where decision_id is not null;

create table if not exists veto.intelligence_leads (
  lead_id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  assessment_id uuid references veto.intelligence_assessments(assessment_id) on delete set null,
  title text not null,
  rationale text not null,
  severity numeric not null check (severity between 0 and 1),
  novelty numeric not null check (novelty between 0 and 1),
  evidence_ids uuid[] not null default '{}',
  decision_impact text not null default 'NONE' check (decision_impact in (
    'NONE','LOWER_CONFIDENCE','WAIT','REDUCE','EXIT','VETO','RECONSIDER'
  )),
  state text not null default 'OPEN' check (state in ('OPEN','INVESTIGATING','CONFIRMED','DISMISSED','EXPIRED')),
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create index if not exists intelligence_leads_open_idx
  on veto.intelligence_leads(created_at desc) where state in ('OPEN','INVESTIGATING');

create table if not exists veto.red_team_assessments (
  red_team_id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references veto.intelligence_assessments(assessment_id) on delete cascade,
  challenge text not null,
  strongest_counter_hypothesis text,
  contradictory_evidence_ids uuid[] not null default '{}',
  disagreement_level text not null check (disagreement_level in ('LOW','MODERATE','HIGH','CRITICAL')),
  confidence numeric not null check (confidence between 0 and 1),
  created_at timestamptz not null default now()
);

create table if not exists veto.intelligence_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references veto.intelligence_assessments(assessment_id) on delete restrict,
  horizon text not null,
  observed_at timestamptz not null,
  classification text not null check (classification in (
    'USEFUL_EARLY_SIGNAL','CONFIRMED_LATE','FALSE_ALARM','DECISION_CHANGING',
    'NON_MATERIAL','PREVENTED_LOSS','MISSED_OPPORTUNITY','UNRESOLVED'
  )),
  market_outcome jsonb not null default '{}'::jsonb,
  decision_outcome_id uuid,
  materiality numeric check (materiality between 0 and 1),
  source_lead_time_seconds numeric,
  notes text,
  created_at timestamptz not null default now(),
  unique(assessment_id, horizon)
);

-- Browser roles cannot mutate intelligence records directly. Product/API reads
-- must use owner-scoped server routes/read models. This avoids accidentally
-- exposing private missions, portfolio theses or source-rights metadata.
alter table veto.intelligence_missions enable row level security;
alter table veto.intelligence_requirements enable row level security;
alter table veto.intelligence_hypotheses enable row level security;
alter table veto.intelligence_evidence enable row level security;
alter table veto.intelligence_evidence_edges enable row level security;
alter table veto.intelligence_assessments enable row level security;
alter table veto.intelligence_leads enable row level security;
alter table veto.red_team_assessments enable row level security;
alter table veto.intelligence_outcomes enable row level security;

revoke all on veto.intelligence_missions from anon, authenticated;
revoke all on veto.intelligence_requirements from anon, authenticated;
revoke all on veto.intelligence_hypotheses from anon, authenticated;
revoke all on veto.intelligence_evidence from anon, authenticated;
revoke all on veto.intelligence_evidence_edges from anon, authenticated;
revoke all on veto.intelligence_assessments from anon, authenticated;
revoke all on veto.intelligence_leads from anon, authenticated;
revoke all on veto.red_team_assessments from anon, authenticated;
revoke all on veto.intelligence_outcomes from anon, authenticated;

comment on table veto.intelligence_missions is
  'FIO mission contract: a target, objective, horizon and capital-preservation priority.';
comment on table veto.intelligence_evidence is
  'Source-aware evidence with event-time, known-time, provenance and rights lineage.';
comment on table veto.intelligence_assessments is
  'Immutable mission assessment; low coverage fails closed instead of inventing certainty.';
comment on table veto.intelligence_outcomes is
  'Proprietary intelligence-memory labels used to measure lead quality and decision impact over time.';
