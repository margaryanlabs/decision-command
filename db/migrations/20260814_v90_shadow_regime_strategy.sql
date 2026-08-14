create schema if not exists veto;

create unique index if not exists shadow_trade_results_session_exchange_decision_uq
  on veto.shadow_trade_results(session_id, exchange, decision_id)
  where decision_id is not null;

create or replace view veto.shadow_regime_strategy_performance as
with base as (
  select
    exchange,
    symbol,
    strategy_mode,
    coalesce(metadata->'regime'->>'primary', metadata->>'primary_regime', 'UNKNOWN') as primary_regime,
    net_return_bps,
    net_pnl_usd,
    entry_slippage_bps,
    mfe_bps,
    mae_bps,
    expected_net_edge_bps,
    closed_at
  from veto.shadow_trade_results
)
select
  exchange,
  symbol,
  strategy_mode,
  primary_regime,
  count(*) filter (where closed_at is not null) as closed_trades,
  count(*) filter (where closed_at is not null and net_pnl_usd > 0) as wins,
  case when count(*) filter (where closed_at is not null)=0 then null
       else count(*) filter (where closed_at is not null and net_pnl_usd > 0)::numeric
            / count(*) filter (where closed_at is not null) end as win_rate,
  avg(net_return_bps) filter (where closed_at is not null) as avg_net_return_bps,
  percentile_cont(0.5) within group (order by net_return_bps) filter (where closed_at is not null) as median_net_return_bps,
  stddev_samp(net_return_bps) filter (where closed_at is not null) as return_volatility_bps,
  sum(net_pnl_usd) filter (where closed_at is not null) as cumulative_net_pnl_usd,
  avg(entry_slippage_bps) filter (where closed_at is not null) as avg_entry_slippage_bps,
  avg(mfe_bps) filter (where closed_at is not null) as avg_mfe_bps,
  avg(mae_bps) filter (where closed_at is not null) as avg_mae_bps,
  avg(expected_net_edge_bps) filter (where closed_at is not null) as avg_expected_net_edge_bps,
  avg(net_return_bps - expected_net_edge_bps) filter (where closed_at is not null and expected_net_edge_bps is not null) as edge_realization_error_bps
from base
group by exchange,symbol,strategy_mode,primary_regime;
