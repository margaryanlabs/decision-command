-- Forward Paper 015 / PUBLIC EVIDENCE OBSERVATORY
-- Add rigorously source-scoped last 120 REAL newly recorded marks and last 40
-- MODELLED fills to an explicitly opt-in research run. No personal data,
-- private credentials, broker trading, or backfilled/synthetic candles.
-- Reuses the already privileged internal function outside exposed schemas.
-- Wrapper remains SECURITY INVOKER; no new grants to browser table roles.
create or replace function veto_forward_projection.published_snapshot()
returns jsonb
language sql stable security definer
set search_path=''
as $$
  select jsonb_build_object(
    'schemaVersion',1,
    'researchAuthority','NOT_VALIDATED',
    'tradingEnabled',false,
    'dataAuthenticity','UNVERIFIED_CANONICAL_FEATURE',
    'protocol',r.protocol,
    'runKey',r.run_key,
    'status',r.status,
    'symbol',r.symbol,
    'sourceClass',r.source_class,
    'startingEquityUsd',r.starting_equity_usd,
    'feeBps',r.fee_bps,
    'slippageBps',r.slippage_bps,
    'maxDrawdownLimitPct',r.maximum_drawdown_pct,
    'observationCount',r.observation_count,
    'precommittedAt',r.precommitted_at,
    'lastMarketTs',r.last_market_ts,
    'lastReceivedAt',r.last_received_at,
    -- This is the source MARK, not a verified executable exchange quote.
    -- The mark and receipt clocks can differ; negative sample age highlights
    -- clock skew rather than claiming authenticated market data.
    'recentMarks',coalesce((
      select jsonb_agg(jsonb_build_object(
        'time',q.market_ts,
        'receivedAt',q.received_at,
        'priceUsd',q.reference_price,
        'sourceAgeSeconds',q.age_at_observation_seconds,
        'gapSeconds',case when q.previous_ts is not null
          then extract(epoch from q.market_ts-q.previous_ts) else null end
      ) order by q.market_ts)
      from (
        select o.*,lag(o.market_ts) over(order by o.market_ts) as previous_ts
        from (
          select market_ts,received_at,reference_price,age_at_observation_seconds
            from veto.research_forward_observations
           where run_key=r.run_key
           order by market_ts desc limit 120
        ) o
      ) q
    ),'[]'::jsonb),
    'recentFills',coalesce((
      select jsonb_agg(jsonb_build_object(
        'strategy',z.strategy,'side',z.side,
        'signalTime',z.signal_ts,'time',z.filled_ts,
        'referencePriceUsd',z.reference_price,
        'virtualPriceUsd',z.virtual_execution_price,
        'quantity',z.quantity,'feeUsd',z.fee_usd,
        'notionalUsd',z.notional_usd
      ) order by z.filled_ts,z.strategy)
      from (
        select strategy,side,signal_ts,filled_ts,reference_price,
               virtual_execution_price,quantity,fee_usd,notional_usd
          from veto.research_forward_fills
         where run_key=r.run_key
         order by filled_ts desc,strategy limit 40
      ) z
    ),'[]'::jsonb),
    'models',coalesce((
      select jsonb_agg(jsonb_build_object(
        'strategy',m.strategy,'cashUsd',m.cash_usd,'quantity',m.quantity,
        'costBasisUsd',m.cost_basis_usd,'feesUsd',m.fees_usd,
        'realizedPnlUsd',m.realized_pnl_usd,'halted',m.halted,
        'equityCurve',coalesce((
          select jsonb_agg(jsonb_build_object(
            'time',recent.market_ts,'equityUsd',recent.equity_usd,
            'drawdownPct',recent.drawdown_pct,
            'exposureUsd',recent.virtual_exposure_usd
          ) order by recent.market_ts)
          from (
            select p.market_ts,p.equity_usd,p.drawdown_pct,p.virtual_exposure_usd
              from veto.research_forward_equity_points p
             where p.run_key=r.run_key and p.strategy=m.strategy
             order by p.market_ts desc limit 120
          ) recent
        ),'[]'::jsonb)
      ) order by m.strategy)
      from veto.research_forward_models m where m.run_key=r.run_key
    ),'[]'::jsonb)
  )
  from veto.research_forward_runs r
  where r.publish_public=true and r.status in ('ACTIVE','HALTED')
    and r.observation_count>0
  order by r.updated_at desc
  limit 1;
$$;

comment on function veto_forward_projection.published_snapshot() is
'Veiled VETO research read-only projection: only operator-published experiment, source marks <=120 and modelled fills <=40, not independent data provenance validation.';
