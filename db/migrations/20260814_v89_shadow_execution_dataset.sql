create schema if not exists veto;

create table if not exists veto.shadow_trade_results (
  shadow_trade_id uuid primary key default gen_random_uuid(),
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  decision_id uuid,
  exchange text not null,
  symbol text not null,
  strategy_mode text not null check (strategy_mode in ('SCALP','INTRADAY')),
  side text not null check (side in ('BUY','SELL')),
  confidence numeric,
  leverage numeric,
  requested_notional_usd numeric not null,
  requested_qty numeric not null,
  expected_move_bps numeric,
  expected_net_edge_bps numeric,
  risk_reward numeric,
  reference_mid numeric,
  requested_entry numeric,
  simulated_entry_vwap numeric,
  entry_slippage_bps numeric,
  filled_qty numeric not null,
  unfilled_qty numeric not null default 0,
  stop_price numeric,
  target_price numeric,
  exit_price numeric,
  exit_reason text check (exit_reason in ('STOP','TARGET','TIME','UNFILLED','OPEN')),
  gross_pnl_usd numeric,
  fees_usd numeric,
  funding_usd numeric,
  net_pnl_usd numeric,
  net_return_bps numeric,
  mfe_bps numeric,
  mae_bps numeric,
  book_observed_at timestamptz,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  assumptions jsonb not null default '{}'::jsonb,
  entry_book jsonb not null default '{}'::jsonb,
  path_summary jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists shadow_trade_results_session_opened_idx
  on veto.shadow_trade_results(session_id, opened_at desc);
create index if not exists shadow_trade_results_strategy_idx
  on veto.shadow_trade_results(exchange, symbol, strategy_mode, opened_at desc);
create index if not exists shadow_trade_results_closed_idx
  on veto.shadow_trade_results(closed_at desc) where closed_at is not null;

create or replace view veto.shadow_strategy_performance as
select
  exchange,
  symbol,
  strategy_mode,
  count(*) filter (where closed_at is not null) as closed_trades,
  count(*) filter (where closed_at is not null and net_pnl_usd > 0) as wins,
  count(*) filter (where closed_at is not null and net_pnl_usd <= 0) as non_wins,
  avg(net_return_bps) filter (where closed_at is not null) as avg_net_return_bps,
  avg(net_pnl_usd) filter (where closed_at is not null) as avg_net_pnl_usd,
  avg(entry_slippage_bps) filter (where closed_at is not null) as avg_entry_slippage_bps,
  avg(mfe_bps) filter (where closed_at is not null) as avg_mfe_bps,
  avg(mae_bps) filter (where closed_at is not null) as avg_mae_bps,
  sum(net_pnl_usd) filter (where closed_at is not null) as cumulative_net_pnl_usd,
  case
    when count(*) filter (where closed_at is not null) = 0 then null
    else (count(*) filter (where closed_at is not null and net_pnl_usd > 0))::numeric
       / count(*) filter (where closed_at is not null)
  end as win_rate
from veto.shadow_trade_results
group by exchange, symbol, strategy_mode;
