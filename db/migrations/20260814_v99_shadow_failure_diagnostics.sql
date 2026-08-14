create schema if not exists veto;

create table if not exists veto.shadow_failure_diagnostics (
  diagnostic_id uuid primary key default gen_random_uuid(),
  session_id uuid references veto.execution_sessions(session_id) on delete cascade,
  shadow_trade_id uuid,
  exchange text not null,
  symbol text not null,
  strategy_mode text not null,
  primary_regime text,
  primary_cause text not null,
  secondary_cause text,
  severity numeric not null,
  expected_net_edge_bps numeric,
  realized_net_return_bps numeric,
  mfe_bps numeric,
  mae_bps numeric,
  expected_slippage_bps numeric,
  realized_slippage_bps numeric,
  expected_cost_bps numeric,
  realized_cost_bps numeric,
  regime_confidence numeric,
  regime_changed_during_trade boolean not null default false,
  portfolio_correlation_surprise numeric not null default 0,
  explanation text,
  calculation_version text not null default 'failure-attribution-v1',
  created_at timestamptz not null default now()
);
create index if not exists shadow_failure_diagnostics_slice_idx
  on veto.shadow_failure_diagnostics(exchange,symbol,strategy_mode,primary_regime,created_at desc);

create table if not exists veto.strategy_monte_carlo_stress (
  stress_id uuid primary key default gen_random_uuid(),
  exchange text not null,
  symbol text not null,
  strategy_mode text not null,
  primary_regime text,
  sample_size integer not null,
  simulations integer not null,
  horizon_trades integer not null,
  median_terminal_return_bps numeric not null,
  p05_terminal_return_bps numeric not null,
  p01_terminal_return_bps numeric not null,
  median_max_drawdown_bps numeric not null,
  p95_max_drawdown_bps numeric not null,
  probability_of_loss numeric not null,
  probability_drawdown_breach numeric not null,
  stress_pass boolean not null,
  reason text,
  calculation_version text not null default 'mc-block-bootstrap-v1',
  evaluated_through timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists strategy_monte_carlo_stress_slice_idx
  on veto.strategy_monte_carlo_stress(exchange,symbol,strategy_mode,primary_regime,created_at desc);

create or replace view veto.shadow_failure_attribution_rollup as
select
  exchange,
  symbol,
  strategy_mode,
  primary_regime,
  primary_cause,
  count(*) as failures,
  avg(severity) as avg_severity,
  avg(realized_net_return_bps) as avg_realized_net_return_bps,
  avg(realized_slippage_bps - expected_slippage_bps) as avg_slippage_surprise_bps,
  max(created_at) as observed_through
from veto.shadow_failure_diagnostics
where primary_cause <> 'NO_FAILURE'
group by exchange,symbol,strategy_mode,primary_regime,primary_cause;

create or replace view veto.strategy_stress_latest as
select distinct on (exchange,symbol,strategy_mode,coalesce(primary_regime,''))
  *
from veto.strategy_monte_carlo_stress
order by exchange,symbol,strategy_mode,coalesce(primary_regime,''),created_at desc;

alter table veto.shadow_failure_diagnostics enable row level security;
alter table veto.strategy_monte_carlo_stress enable row level security;
revoke all on veto.shadow_failure_diagnostics from anon, authenticated;
revoke all on veto.strategy_monte_carlo_stress from anon, authenticated;
