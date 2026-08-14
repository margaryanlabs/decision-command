create schema if not exists veto;

create table if not exists veto.portfolio_risk_snapshots (
  portfolio_risk_snapshot_id uuid primary key default gen_random_uuid(),
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  decision_id uuid,
  exchange text not null,
  symbol text not null,
  action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
  size_multiplier numeric not null check (size_multiplier >= 0 and size_multiplier <= 1),
  gross_exposure_multiple numeric not null,
  net_exposure_multiple numeric not null,
  portfolio_risk_fraction numeric not null,
  expected_shortfall_fraction numeric not null,
  max_symbol_fraction numeric not null,
  max_factor_fraction numeric not null,
  max_correlated_overlap numeric not null,
  reasons jsonb not null default '[]'::jsonb,
  inputs jsonb not null default '{}'::jsonb,
  calculation_version text not null default 'portfolio-risk-v1',
  created_at timestamptz not null default now()
);

create index if not exists portfolio_risk_snapshots_session_created_idx
  on veto.portfolio_risk_snapshots(session_id, created_at desc);
create index if not exists portfolio_risk_snapshots_symbol_created_idx
  on veto.portfolio_risk_snapshots(exchange, symbol, created_at desc);

-- Empirical correlation of daily shadow returns. Requiring at least 20 overlapping
-- observations avoids pretending a handful of coincident trades is stable correlation.
create or replace view veto.shadow_symbol_daily_returns as
select
  exchange,
  symbol,
  date_trunc('day', closed_at) as day,
  avg(net_return_bps) as avg_net_return_bps,
  count(*) as trades
from veto.shadow_trade_results
where closed_at is not null
  and net_return_bps is not null
group by exchange, symbol, date_trunc('day', closed_at);

create or replace view veto.shadow_symbol_correlations as
select
  a.exchange,
  a.symbol as symbol_a,
  b.symbol as symbol_b,
  count(*) as overlapping_days,
  corr(a.avg_net_return_bps::double precision, b.avg_net_return_bps::double precision)::numeric as correlation,
  max(a.day) as observed_through
from veto.shadow_symbol_daily_returns a
join veto.shadow_symbol_daily_returns b
  on b.exchange=a.exchange
 and b.day=a.day
 and b.symbol > a.symbol
group by a.exchange,a.symbol,b.symbol
having count(*) >= 20;

create or replace view veto.session_open_position_risk as
select
  p.session_id,
  p.exchange,
  p.symbol,
  case when upper(coalesce(p.side,'')) in ('BUY','LONG') then 'LONG' else 'SHORT' end as side,
  abs(coalesce(p.position_qty,0) * coalesce(p.mark_price,0)) as notional_usd,
  coalesce(p.unrealized_pnl_usd,0) as unrealized_pnl_usd,
  p.observed_at
from veto.position_snapshots p
join (
  select session_id,exchange,symbol,max(observed_at) observed_at
  from veto.position_snapshots
  group by session_id,exchange,symbol
) latest
  on latest.session_id=p.session_id
 and latest.exchange=p.exchange
 and latest.symbol=p.symbol
 and latest.observed_at=p.observed_at
where abs(coalesce(p.position_qty,0)) > 0;
