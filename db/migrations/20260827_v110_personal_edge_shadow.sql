-- V110: Personal Edge shadow validation / counterfactual firewall ledger.
-- Research-only. Never grants execution authority and never auto-enforces behavioral blocks.

create table if not exists veto.personal_edge_shadow_runs (
  shadow_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  account_id text not null,
  decision_id uuid,
  observation_id uuid not null references veto.personal_trade_observations(observation_id) on delete cascade,
  assessed_at timestamptz not null,
  actual_realized_r numeric not null,
  actual_return_bps numeric not null,
  baseline_action text not null default 'TAKE',
  shadow_action text not null check(shadow_action in ('TAKE','WAIT','VETO')),
  shadow_state text not null check(shadow_state in ('INSUFFICIENT_HISTORY','CLEAR','WAIT','VETO')),
  shadow_confidence numeric not null check(shadow_confidence between 0 and 1),
  shadow_risk_score numeric not null check(shadow_risk_score between 0 and 100),
  avoided_loss_r numeric not null default 0,
  missed_opportunity_r numeric not null default 0,
  protected_return_bps numeric not null default 0,
  foregone_return_bps numeric not null default 0,
  counterfactual_realized_r numeric not null default 0,
  counterfactual_return_bps numeric not null default 0,
  matched_segments jsonb not null default '[]'::jsonb,
  methodology_version text not null,
  created_at timestamptz not null default now(),
  unique(user_id,account_id,observation_id,methodology_version)
);

create index if not exists personal_edge_shadow_user_time_idx
  on veto.personal_edge_shadow_runs(user_id,account_id,assessed_at desc);

create table if not exists veto.personal_edge_shadow_performance (
  user_id uuid not null,
  account_id text not null,
  computed_at timestamptz not null,
  methodology_version text not null,
  n integer not null default 0,
  blocked_n integer not null default 0,
  avoided_loss_n integer not null default 0,
  missed_opportunity_n integer not null default 0,
  avoided_loss_r numeric not null default 0,
  missed_opportunity_r numeric not null default 0,
  actual_total_r numeric not null default 0,
  shadow_total_r numeric not null default 0,
  actual_mean_r numeric,
  shadow_mean_r numeric,
  improvement_r numeric,
  actual_max_drawdown_r numeric,
  shadow_max_drawdown_r numeric,
  drawdown_reduction_r numeric,
  block_precision numeric,
  sample_status text not null check(sample_status in ('INSUFFICIENT','OBSERVED','PROMOTION_REVIEW')),
  primary key(user_id,account_id)
);

alter table veto.personal_edge_shadow_runs enable row level security;
alter table veto.personal_edge_shadow_performance enable row level security;

create policy personal_edge_shadow_runs_owner_select on veto.personal_edge_shadow_runs
  for select to authenticated using (user_id = auth.uid());
create policy personal_edge_shadow_performance_owner_select on veto.personal_edge_shadow_performance
  for select to authenticated using (user_id = auth.uid());

revoke insert,update,delete on veto.personal_edge_shadow_runs from anon, authenticated;
revoke insert,update,delete on veto.personal_edge_shadow_performance from anon, authenticated;

comment on table veto.personal_edge_shadow_runs is
  'Research-only counterfactual comparison of actual user outcomes versus a behavioral WAIT/VETO firewall.';
comment on table veto.personal_edge_shadow_performance is
  'Per-user sample-gated proof of whether the behavioral firewall would have improved expectancy or reduced drawdown.';
