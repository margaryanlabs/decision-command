"""Small public health projection derived exclusively from stored observations."""
import asyncpg


async def publish_data_health(pool: asyncpg.Pool, symbols: list[str]) -> None:
    """Refresh the complete public health surface in one database round-trip.

    `observed_at` always remains the timestamp of the underlying canonical evidence.
    `updated_at` is the projection timestamp and is written once for the complete batch,
    so operators can distinguish source freshness from projection liveness without
    sequential per-row write skew.
    """
    # A busy Supavisor pool must not block the health lane indefinitely.
    # The outer loop also applies a 15s deadline to SQL and any app stalls.
    async with pool.acquire(timeout=8) as conn:
        await conn.execute(
            """with health_rows as (
              select 'market'::text as dataset,symbol as instrument_id,event_ts as observed_at,
                     'market safety / normalized venues'::text as source,'LIVE'::text as status,
                     data_quality_status::text as detail,30::int as stale_after_seconds
                from public.veto_market_state_latest where symbol=any($1::text[])
              union all
              -- A per-asset durable raw-book checkpoint distinguishes a healthy
              -- websocket/worker from a scoring pipeline stalled for one symbol.
              -- The public row exposes only evidence age, not prices or orders.
              select 'orderbook',s.symbol,cp.observed_at,'bybit orderbook checkpoint',
                     case when cp.observed_at is null then 'PENDING' else 'LIVE' end,
                     'Durable market-source ACK',30
                from unnest($1::text[]) s(symbol)
                left join veto.ingestion_checkpoints cp
                  on cp.venue='bybit' and cp.feed='orderbook' and cp.symbol=s.symbol
              union all
              select 'features',s.symbol,f.event_ts,coalesce(array_to_string(f.source_venues,', '),'market providers'),
                     case when f.event_ts is null then 'PENDING' else 'LIVE' end,
                     'Persisted market observations',30
                from unnest($1::text[]) s(symbol)
                left join lateral (
                  select f.event_ts,f.source_venues from veto.feature_snapshots f
                   -- Canonical storage uses uppercase market symbols; keep the
                   -- indexed column bare so (symbol,event_ts DESC) is usable.
                   where f.symbol=upper(s.symbol) order by f.event_ts desc limit 1
                ) f on true
              union all
              select 'regime',split_part(instrument_id,'-',1),observed_at,regime_model_version,
                     'LIVE',primary_regime,45 from public.veto_live_regime_latest
               where split_part(instrument_id,'-',1)=any($1::text[])
              union all
              select 'decision',symbol,max(event_ts),'admission-v0.2','LIVE',
                     'Persisted market admission; portfolio reviewed separately',30
                from public.veto_trade_admission_latest where symbol=any($1::text[]) group by symbol
              union all
              select 'history',symbol,last_observed_at,'canonical public decision ledger','LIVE',
                     null,45 from public.veto_live_monitoring_status where symbol=any($1::text[])
              union all
              select 'proof','SYSTEM',max(created_at),'observed admission proof',
                     case when count(*)=0 then 'PENDING' else 'LIVE' end,
                     'Observed outcomes; validation remains subject to sample and cost limitations',900
                from veto.backtest_runs where config->>'type'='proof_of_edge_v2' and status='completed'
              union all
              select 'context',symbol,max(event_ts),'institutional providers',
                     case
                       when min(coalesce((external_context->>'coverage')::numeric,0))>=80 then 'LIVE'
                       when min(coalesce((external_context->>'coverage')::numeric,0))>0 then 'DEGRADED'
                       else 'UNAVAILABLE'
                     end,
                     'Macro, positioning and event coverage: '
                       || min(coalesce(external_context->>'coverage','0')) || '%'
                       || ' · sources: ' || max(coalesce(external_context->>'source_count','0'))
                       || ' · missing: '
                       || coalesce(nullif(regexp_replace(max(coalesce(external_context->>'missing','[]')), '[\\[\\]"]', '', 'g'),''),'none')
                       || ' · stale: '
                       || coalesce(nullif(regexp_replace(max(coalesce(external_context->>'stale','[]')), '[\\[\\]"]', '', 'g'),''),'none'),60
                from public.veto_trade_admission_latest where symbol=any($1::text[]) group by symbol
              union all
              select 'worker','SYSTEM',max(heartbeat_at),'canonical intelligence worker','LIVE',null,45
                from public.veto_runtime_health_latest
            ), normalized as (
              select dataset,instrument_id,observed_at,coalesce(source,'market providers') as source,
                     case
                       when observed_at is null then 'PENDING'
                       when now() - observed_at > stale_after_seconds * interval '1 second' then 'DEGRADED'
                       else status
                     end as status,
                     detail,stale_after_seconds
                from health_rows
            )
            insert into public.veto_data_health_latest
              (dataset,instrument_id,observed_at,source,status,detail,stale_after_seconds,updated_at)
            select dataset,instrument_id,observed_at,source,status,detail,stale_after_seconds,now()
              from normalized
            on conflict(dataset,instrument_id) do update set
              observed_at=excluded.observed_at,
              source=excluded.source,
              status=excluded.status,
              detail=excluded.detail,
              stale_after_seconds=excluded.stale_after_seconds,
              updated_at=excluded.updated_at
            """,
            symbols,
        )
