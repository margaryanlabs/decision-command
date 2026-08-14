create schema if not exists veto;

create unique index if not exists shadow_trade_results_decision_session_exchange_uq
  on veto.shadow_trade_results(session_id, exchange, decision_id)
  where decision_id is not null;

create or replace view veto.shadow_regime_strategy_performance as
with expanded as (
  select
    s.*,
    coalesce(s.metadata->'regime','{}'::jsonb) as regime_json,
    (
      select key
      from jsonb_each_text(coalesce(s.metadata->'regime','{}'::jsonb))
      order by case when value ~ '^-?[0-9]+(\.[0-9]+)?$' then value::numeric else 0 end desc, key
      limit 1
    ) as primary_regime
  from veto.shadow_trade_results s
  where s.closed_at is not null
)
select
  exchange,
  symbol,
  strategy_mode,
  coalesce(primary_regime,'UNKNOWN') as primary_regime,
  count(*) as closed_trades,
  count(*) filter (where net_pnl_usd > 0) as wins,
  count(*) filter (where net_pnl_usd <= 0) as non_wins,
  avg(net_return_bps) as avg_net_return_bps,
  percentile_cont(0.5) within group (order by net_return_bps) as median_net_return_bps,
  avg(net_pnl_usd) as avg_net_pnl_usd,
  sum(net_pnl_usd) as cumulative_net_pnl_usd,
  avg(entry_slippage_bps) as avg_entry_slippage_bps,
  avg(mfe_bps) as avg_mfe_bps,
  avg(mae_bps) as avg_mae_bps,
  avg(expected_net_edge_bps) as avg_expected_net_edge_bps,
  avg(net_return_bps - coalesce(expected_net_edge_bps,0)) as avg_edge_realization_error_bps,
  (count(*) filter (where net_pnl_usd > 0))::numeric / nullif(count(*),0) as win_rate,
  stddev_samp(net_return_bps) as return_stddev_bps
from expanded
group by exchange,symbol,strategy_mode,coalesce(primary_regime,'UNKNOWN');

create or replace view veto.shadow_strategy_eligibility as
select
  exchange,
  symbol,
  strategy_mode,
  primary_regime,
  closed_trades,
  win_rate,
  avg_net_return_bps,
  median_net_return_bps,
  cumulative_net_pnl_usd,
  avg_entry_slippage_bps,
  avg_edge_realization_error_bps,
  case
    when closed_trades < 100 then 'INSUFFICIENT_SAMPLE'
    when avg_net_return_bps <= 0 or cumulative_net_pnl_usd <= 0 then 'NEGATIVE_EDGE'
    when win_rate < 0.50 then 'WEAK_HIT_RATE'
    when avg_entry_slippage_bps is null then 'MISSING_EXECUTION_EVIDENCE'
    else 'SHADOW_ELIGIBLE'
  end as eligibility
from veto.shadow_regime_strategy_performance;
