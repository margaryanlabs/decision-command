create schema if not exists veto;

create table if not exists veto.execution_account_snapshots (
  snapshot_id bigserial primary key,
  session_id uuid not null references veto.execution_sessions(session_id) on delete cascade,
  exchange text not null,
  equity_usd numeric,
  available_balance_usd numeric,
  margin_balance_usd numeric,
  observed_at timestamptz not null default now(),
  raw jsonb not null default '{}'::jsonb
);
create index if not exists execution_account_snapshots_session_ts_idx on veto.execution_account_snapshots(session_id, observed_at desc);

create or replace view veto.execution_daily_realized_pnl as
select
  session_id,
  exchange,
  date_trunc('day', event_ts) as trading_day,
  sum(coalesce(realized_pnl_usd,0)) as gross_realized_pnl_usd,
  sum(coalesce(fee_usd,0)) as fees_usd,
  sum(coalesce(funding_usd,0)) as funding_usd,
  sum(coalesce(net_realized_pnl_usd,0)) as net_realized_pnl_usd
from veto.position_ledgers
group by session_id, exchange, date_trunc('day', event_ts);

comment on view veto.execution_daily_realized_pnl is 'Net realized execution PnL after explicit fees and funding; used by daily loss governor.';
