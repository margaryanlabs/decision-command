create schema if not exists veto;

create or replace view veto.shadow_confidence_calibration as
with base as (
  select
    exchange,
    symbol,
    strategy_mode,
    coalesce(metadata->'regime'->>'primary', metadata->>'primary_regime', 'UNKNOWN') as primary_regime,
    greatest(0, least(100, coalesce(confidence,0))) as confidence_pct,
    case when net_pnl_usd > 0 then 1::numeric else 0::numeric end as win,
    net_return_bps
  from veto.shadow_trade_results
  where closed_at is not null
), bucketed as (
  select *, floor(confidence_pct / 10) * 10 as confidence_bucket
  from base
)
select
  exchange,
  symbol,
  strategy_mode,
  primary_regime,
  confidence_bucket,
  count(*) as samples,
  avg(confidence_pct) / 100.0 as stated_confidence,
  avg(win) as observed_win_rate,
  avg(net_return_bps) as avg_net_return_bps,
  avg(abs((confidence_pct / 100.0) - win)) as mean_absolute_calibration_error,
  avg(power((confidence_pct / 100.0) - win, 2)) as brier_score
from bucketed
group by exchange,symbol,strategy_mode,primary_regime,confidence_bucket;

create or replace view veto.shadow_strategy_risk_memory as
with ordered as (
  select
    exchange,
    symbol,
    strategy_mode,
    coalesce(metadata->'regime'->>'primary', metadata->>'primary_regime', 'UNKNOWN') as primary_regime,
    closed_at,
    net_return_bps,
    sum(coalesce(net_return_bps,0)) over(
      partition by exchange,symbol,strategy_mode,
        coalesce(metadata->'regime'->>'primary', metadata->>'primary_regime', 'UNKNOWN')
      order by closed_at rows between unbounded preceding and current row
    ) as equity_curve_bps
  from veto.shadow_trade_results
  where closed_at is not null
), curve as (
  select *,
    max(equity_curve_bps) over(
      partition by exchange,symbol,strategy_mode,primary_regime
      order by closed_at rows between unbounded preceding and current row
    ) as running_peak_bps
  from ordered
), stats as (
  select
    exchange,symbol,strategy_mode,primary_regime,
    count(*) as closed_trades,
    min(equity_curve_bps - running_peak_bps) as max_drawdown_bps,
    avg(net_return_bps) filter(where closed_at >= now() - interval '1 day') as avg_return_1d_bps,
    avg(net_return_bps) filter(where closed_at >= now() - interval '7 days') as avg_return_7d_bps,
    stddev_samp(net_return_bps) filter(where closed_at >= now() - interval '7 days') as volatility_7d_bps,
    count(*) filter(where net_return_bps < 0 and closed_at >= now() - interval '1 day') as losses_1d,
    count(*) filter(where closed_at >= now() - interval '1 day') as trades_1d
  from curve
  group by exchange,symbol,strategy_mode,primary_regime
)
select * from stats;
