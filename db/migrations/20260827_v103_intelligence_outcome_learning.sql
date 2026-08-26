-- V103: outcome learning for VETO Financial Intelligence Officer.
-- This migration turns intelligence assessments into a measurable proprietary
-- dataset: which sources contributed, whether the lead mattered, and whether
-- it changed a later decision. It does not infer causality from correlation.

create table if not exists veto.intelligence_outcome_sources (
  outcome_id uuid not null references veto.intelligence_outcomes(outcome_id) on delete cascade,
  source text not null,
  contribution_weight numeric not null default 1 check (contribution_weight between 0 and 1),
  earliest_known_at timestamptz,
  evidence_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key(outcome_id, source)
);

create index if not exists intelligence_outcome_sources_source_idx
  on veto.intelligence_outcome_sources(source, created_at desc);

create table if not exists veto.intelligence_source_performance (
  source text primary key,
  computed_at timestamptz not null,
  methodology_version text not null,
  n integer not null check (n >= 0),
  useful_rate numeric,
  false_alarm_rate numeric,
  decision_change_rate numeric,
  prevented_loss_rate numeric,
  missed_opportunity_rate numeric,
  mean_materiality numeric,
  mean_lead_time_seconds numeric,
  reliability_score numeric,
  sample_status text not null check (sample_status in ('INSUFFICIENT','OBSERVED')),
  details jsonb not null default '{}'::jsonb
);

create table if not exists veto.unknown_unknown_leads (
  lead_id uuid primary key default gen_random_uuid(),
  mission_id uuid references veto.intelligence_missions(mission_id) on delete cascade,
  target text not null,
  observed_at timestamptz not null,
  methodology_version text not null,
  score numeric not null check (score between 0 and 1),
  novelty numeric not null check (novelty between 0 and 1),
  severity numeric not null check (severity between 0 and 1),
  affected_features text[] not null default '{}',
  affected_families text[] not null default '{}',
  relationship_breaks text[] not null default '{}',
  reasons text[] not null default '{}',
  publishable boolean not null default false,
  state text not null default 'RESEARCH' check (state in ('RESEARCH','OPEN','CONFIRMED','DISMISSED','EXPIRED')),
  created_at timestamptz not null default now()
);

create index if not exists unknown_unknown_leads_target_time_idx
  on veto.unknown_unknown_leads(target, observed_at desc);
create index if not exists unknown_unknown_leads_open_idx
  on veto.unknown_unknown_leads(observed_at desc)
  where state in ('RESEARCH','OPEN');

alter table veto.intelligence_outcome_sources enable row level security;
alter table veto.intelligence_source_performance enable row level security;
alter table veto.unknown_unknown_leads enable row level security;

revoke all on veto.intelligence_outcome_sources from anon, authenticated;
revoke all on veto.intelligence_source_performance from anon, authenticated;
revoke all on veto.unknown_unknown_leads from anon, authenticated;

comment on table veto.intelligence_outcome_sources is
  'Source contribution lineage for intelligence outcomes; used for observed source-quality learning.';
comment on table veto.intelligence_source_performance is
  'Sample-gated descriptive performance of intelligence sources; not a causal-alpha claim.';
comment on table veto.unknown_unknown_leads is
  'Anomaly/relationship-break research leads. A lead is not a trade recommendation.';
