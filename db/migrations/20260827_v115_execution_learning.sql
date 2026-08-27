-- V115: Execution outcome / venue learning.
-- Research-only learning layer. No automatic live routing authority.

create table if not exists veto.execution_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  execution_plan_id uuid,
  decision_id uuid,
  venue text not null,
  symbol text not null,
  side text not null,
  observed_at timestamptz not null default now(),
  market_regime text not null default 'UNKNOWN',
  utc_hour integer not null check(utc_hour between 0 and 23),
  requested_notional_usd numeric not null,
  filled_notional_usd numeric not null,
  predicted_cost_bps numeric not null,
  realized_cost_bps numeric not null,
  fill_ratio numeric not null check(fill_ratio between 0 and 1),
  adverse_selection_bps numeric not null,
  reference_price numeric,
  average_fill_price numeric,
  methodology_version text not null default 'execution-learning-v1',
  created_at timestamptz not null default now()
);

create index if not exists execution_outcomes_segment_idx
  on veto.execution_outcomes(venue,symbol,market_regime,utc_hour,observed_at desc);

create table if not exists veto.execution_venue_performance (
  segment_key text primary key,
  venue text not null,
  symbol text not null,
  size_bucket text not null,
  market_regime text not null,
  hour_bucket text not null,
  computed_at timestamptz not null,
  n integer not null default 0,
  mean_prediction_error_bps numeric,
  mean_realized_cost_bps numeric,
  mean_fill_ratio numeric,
  mean_adverse_selection_bps numeric,
  sample_status text not null check(sample_status in ('INSUFFICIENT','OBSERVED')),
  methodology_version text not null default 'execution-learning-v1'
);

create table if not exists veto.execution_shadow_reviews (
  review_id uuid primary key default gen_random_uuid(),
  segment_scope text not null,
  computed_at timestamptz not null default now(),
  n integer not null,
  baseline_realized_cost_bps numeric not null,
  challenger_realized_cost_bps numeric not null,
  improvement_bps numeric not null,
  baseline_fill_ratio numeric not null,
  challenger_fill_ratio numeric not null,
  baseline_adverse_selection_bps numeric not null,
  challenger_adverse_selection_bps numeric not null,
  state text not null check(state in ('INSUFFICIENT','HOLD_SHADOW','PROMOTION_REVIEW')),
  methodology_version text not null default 'execution-shadow-v1'
);

alter table veto.execution_outcomes enable row level security;
alter table veto.execution_venue_performance enable row level security;
alter table veto.execution_shadow_reviews enable row level security;
revoke all on veto.execution_outcomes from anon,authenticated;
revoke all on veto.execution_venue_performance from anon,authenticated;
revoke all on veto.execution_shadow_reviews from anon,authenticated;
