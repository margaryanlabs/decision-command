create schema if not exists veto;

create table if not exists veto.strategy_walk_forward_status (
  exchange text not null,
  symbol text not null,
  strategy_mode text not null check (strategy_mode in ('SCALP','INTRADAY')),
  primary_regime text not null,
  role text not null check (role in ('CHAMPION','CHALLENGER','REJECTED','INSUFFICIENT')),
  train_n integer not null default 0,
  eval_n integer not null default 0,
  train_mean_bps numeric,
  eval_mean_bps numeric,
  eval_win_rate numeric,
  eval_max_drawdown_bps numeric,
  stability_ratio numeric,
  evaluated_through timestamptz,
  calculation_version text not null default 'walk-forward-v1',
  updated_at timestamptz not null default now(),
  primary key(exchange,symbol,strategy_mode,primary_regime)
);

create index if not exists strategy_walk_forward_status_role_idx
  on veto.strategy_walk_forward_status(role, updated_at desc);

create or replace view veto.strategy_live_eligibility as
select
  p.exchange,
  p.symbol,
  p.strategy_mode,
  p.primary_regime,
  p.closed_trades,
  p.win_rate,
  p.avg_net_return_bps,
  p.return_volatility_bps,
  w.role as walk_forward_role,
  w.eval_n,
  w.eval_mean_bps,
  w.eval_win_rate,
  w.eval_max_drawdown_bps,
  w.stability_ratio,
  case
    when w.role = 'CHAMPION'
      and coalesce(w.eval_n,0) >= 100
      and coalesce(w.eval_mean_bps,0) > 0
      and coalesce(w.eval_win_rate,0) >= 0.50
      and coalesce(w.stability_ratio,0) >= 0.70
    then true else false
  end as live_eligible
from veto.shadow_regime_strategy_performance p
left join veto.strategy_walk_forward_status w
  on w.exchange=p.exchange
 and w.symbol=p.symbol
 and w.strategy_mode=p.strategy_mode
 and w.primary_regime=p.primary_regime;
