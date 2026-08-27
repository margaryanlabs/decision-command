-- V112: deterministic institutional stress testing and contagion results.

create table if not exists veto.fund_stress_scenarios (
  scenario_id text primary key,
  methodology_version text not null,
  factor_shocks jsonb not null,
  liquidity_shock numeric not null default 0,
  margin_shock numeric not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists veto.fund_stress_results (
  result_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  fund_id text not null,
  scenario_id text not null references veto.fund_stress_scenarios(scenario_id),
  observed_at timestamptz not null default now(),
  total_pnl_usd numeric not null,
  loss_pct_equity numeric not null,
  liquidity_loss_usd numeric not null default 0,
  margin_pressure_usd numeric not null default 0,
  stressed_gross_leverage numeric not null,
  state text not null check(state in ('CLEAR','WATCH','VETO')),
  top_loss_positions jsonb not null default '[]'::jsonb,
  contagion_paths jsonb not null default '[]'::jsonb,
  methodology_version text not null
);

create index if not exists fund_stress_results_org_time_idx
  on veto.fund_stress_results(organization_id,fund_id,observed_at desc);
create index if not exists fund_stress_results_scenario_idx
  on veto.fund_stress_results(scenario_id,observed_at desc);

alter table veto.fund_stress_scenarios enable row level security;
alter table veto.fund_stress_results enable row level security;
revoke all on veto.fund_stress_scenarios from anon, authenticated;
revoke all on veto.fund_stress_results from anon, authenticated;

comment on table veto.fund_stress_results is
  'Institutional research/risk outputs from deterministic stress scenarios. No automatic execution authority.';
