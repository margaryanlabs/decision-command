-- VETO P0 / PRODUCTION READ-ONLY SOURCE RECOVERY CHECK
-- Tested against production Supabase on 2026-10-12: all 10 primary assets stale.
-- This query does NOT change permissions, execution, worker leases or data.
-- IMPORTANT: PRIMARY_SOURCE_RECENT_60S does not equal approved for trading.
-- Observe strict worker /market-readyz, regime, safety, admission and risk gates separately.
-- Ack timestamps reflect DB persistence, NOT primary source freshness.
with assets(symbol) as (
  values ('BTC'),('ETH'),('SOL'),('BNB'),('XRP'),('DOGE'),
         ('AVAX'),('LINK'),('SUI'),('AAVE')
), primary_ingest as (
  select symbol,
    max(observed_at) filter (where feed='trades') as trade_source_at,
    max(received_at) filter (where feed='trades') as trade_ack_at,
    max(observed_at) filter (where feed='orderbook') as book_source_at,
    max(received_at) filter (where feed='orderbook') as book_ack_at
  from veto.ingestion_checkpoints
  where venue='bybit' and feed in ('trades','orderbook')
  group by symbol
), admissions as (
  select symbol,max(event_ts) as admission_at
  from public.veto_trade_admission_latest
  group by symbol
)
select a.symbol,now() as observed_at,
  p.trade_source_at,p.trade_ack_at,
  p.book_source_at,p.book_ack_at,
  m.event_ts as market_state_at,m.market_state,
  s.event_ts as safety_at,
  admissions.admission_at,
  case
    when p.trade_source_at is null or p.book_source_at is null
      then 'MISSING_PRIMARY_SOURCE'
    when p.trade_source_at > now() + interval '5 seconds'
      or p.book_source_at > now() + interval '5 seconds'
      then 'INVALID_FUTURE_TIME'
    when p.trade_source_at >= now() - interval '60 seconds'
      and p.book_source_at >= now() - interval '60 seconds'
      then 'PRIMARY_SOURCE_RECENT_60S'
    else 'PRIMARY_SOURCE_STALE'
  end as primary_source_diagnostic
from assets a
left join primary_ingest p using (symbol)
left join public.veto_market_state_latest m on m.symbol=a.symbol
left join public.veto_market_safety_latest s on s.symbol=a.symbol
left join admissions on admissions.symbol=a.symbol
order by case a.symbol when 'BTC' then 1 when 'ETH' then 2 when 'SOL' then 3 else 4 end,
 a.symbol;
