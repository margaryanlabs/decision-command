-- V109: Personal Edge / trader behavioral intelligence.
-- Private per-user memory. No cross-user aggregation and no automatic execution authority.

create table if not exists veto.personal_trade_observations (
  observation_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  account_id text not null,
  decision_id uuid,
  observed_at timestamptz not null,
  instrument_id text not null,
  direction text not null,
  strategy_tag text not null default 'UNSPECIFIED',
  market_regime text not null default 'UNKNOWN',
  leverage numeric not null default 0,
  planned_risk_pct numeric not null default 0,
  pretrade_drawdown_pct numeric not null default 0,
  prior_win_streak integer not null default 0,
  prior_loss_streak integer not null default 0,
  realized_r numeric,
  net_return_bps numeric,
  outcome_verified boolean not null default false,
  methodology_version text not null default 'personal-edge-v1',
  created_at timestamptz not null default now(),
  unique(user_id,account_id,decision_id)
);

create index if not exists personal_trade_observations_user_time_idx
  on veto.personal_trade_observations(user_id,account_id,observed_at desc);
create index if not exists personal_trade_observations_regime_idx
  on veto.personal_trade_observations(user_id,account_id,market_regime,observed_at desc);

create table if not exists veto.personal_edge_segments (
  user_id uuid not null,
  account_id text not null,
  segment_key text not null,
  computed_at timestamptz not null,
  n integer not null default 0,
  win_rate numeric,
  expectancy_r numeric,
  mean_return_bps numeric,
  sample_status text not null check(sample_status in ('INSUFFICIENT','OBSERVED')),
  methodology_version text not null default 'personal-edge-v1',
  primary key(user_id,account_id,segment_key)
);

create table if not exists veto.personal_risk_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  account_id text not null,
  decision_id uuid,
  assessed_at timestamptz not null default now(),
  state text not null check(state in ('INSUFFICIENT_HISTORY','CLEAR','WAIT','VETO')),
  risk_score numeric not null check(risk_score between 0 and 100),
  confidence numeric not null check(confidence between 0 and 1),
  reasons jsonb not null default '[]'::jsonb,
  matched_segments jsonb not null default '[]'::jsonb,
  enforced boolean not null default false,
  methodology_version text not null default 'personal-edge-v1'
);

create index if not exists personal_risk_assessments_user_time_idx
  on veto.personal_risk_assessments(user_id,account_id,assessed_at desc);

alter table veto.personal_trade_observations enable row level security;
alter table veto.personal_edge_segments enable row level security;
alter table veto.personal_risk_assessments enable row level security;

create policy personal_trade_observations_owner_select on veto.personal_trade_observations
  for select to authenticated using (user_id = auth.uid());
create policy personal_edge_segments_owner_select on veto.personal_edge_segments
  for select to authenticated using (user_id = auth.uid());
create policy personal_risk_assessments_owner_select on veto.personal_risk_assessments
  for select to authenticated using (user_id = auth.uid());

revoke insert,update,delete on veto.personal_trade_observations from anon, authenticated;
revoke insert,update,delete on veto.personal_edge_segments from anon, authenticated;
revoke insert,update,delete on veto.personal_risk_assessments from anon, authenticated;

comment on table veto.personal_trade_observations is
  'Verified per-user decision/trade outcomes used only for that user personal edge profile.';
comment on table veto.personal_edge_segments is
  'Sample-gated behavioral segments; never pooled across users.';
comment on table veto.personal_risk_assessments is
  'Research/admission behavioral risk output. Enforcement is explicit and false by default.';
