"""Small public health projection derived exclusively from stored observations."""
from datetime import datetime, timezone

import asyncpg


async def publish_data_health(pool: asyncpg.Pool, symbols: list[str]) -> None:
    async with pool.acquire() as conn:
        rows = await conn.fetch("""
          select 'market' as dataset,symbol as instrument_id,event_ts as observed_at,
                 'market safety / normalized venues' as source,'LIVE' as status,
                 data_quality_status as detail,30 as stale_after_seconds
            from public.veto_market_state_latest where symbol=any($1::text[])
          union all
          select 'features',s.symbol,f.event_ts,array_to_string(f.source_venues,', '),
                 case when f.event_ts is null then 'PENDING' else 'LIVE' end,
                 'Persisted market observations',30
            from unnest($1::text[]) s(symbol)
            left join lateral (select event_ts,source_venues from veto.feature_snapshots
              where symbol=s.symbol order by event_ts desc limit 1) f on true
          union all
          select 'regime',split_part(instrument_id,'-',1),observed_at,regime_model_version,
                 'LIVE',primary_regime,45 from public.veto_live_regime_latest
          union all
          select 'decision',symbol,max(event_ts),'admission-v0.2','LIVE',
                 'Persisted market admission; portfolio reviewed separately',30
            from public.veto_trade_admission_latest where symbol=any($1::text[]) group by symbol
          union all
          select 'history',symbol,last_observed_at,'canonical public decision ledger','LIVE',
                 null,45 from public.veto_live_monitoring_status
          union all
          select 'proof','SYSTEM',max(created_at),'observed admission proof',
                 case when count(*)=0 then 'PENDING' else 'LIVE' end,
                 'Observed outcomes; validation remains subject to sample and cost limitations',900
            from veto.backtest_runs where config->>'type'='proof_of_edge_v2' and status='completed'
          union all
          select 'context',symbol,max(event_ts),'institutional providers',
                 case when min(coalesce((external_context->>'coverage')::numeric,0))>=80 then 'LIVE' else 'UNAVAILABLE' end,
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
        """, symbols)
        now = datetime.now(timezone.utc)
        for row in rows:
            item = dict(row)
            at = item["observed_at"]
            if at is None:
                item["status"] = "PENDING"
            elif (now - at).total_seconds() > item["stale_after_seconds"]:
                item["status"] = "DEGRADED"
            await conn.execute("""
                insert into public.veto_data_health_latest
                  (dataset,instrument_id,observed_at,source,status,detail,stale_after_seconds,updated_at)
                values($1,$2,$3,$4,$5,$6,$7,now())
                on conflict(dataset,instrument_id) do update set
                  observed_at=excluded.observed_at,source=excluded.source,status=excluded.status,
                  detail=excluded.detail,stale_after_seconds=excluded.stale_after_seconds,updated_at=now()
            """, item["dataset"],item["instrument_id"],at,item["source"] or "market providers",
                 item["status"],item["detail"],item["stale_after_seconds"])
