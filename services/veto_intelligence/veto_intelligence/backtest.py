from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime

from .connection import open_connection

HORIZONS = {"5s": 5, "30s": 30, "5m": 300}


async def evaluate(dsn: str, model_version: str = "safety-v0.1") -> dict:
    conn = await open_connection(dsn)
    try:
        rows = await conn.fetch(
            """
            select s.id,s.symbol,s.event_ts,s.safety_score,s.verdict,f.mid_price
            from veto.market_safety_scores s
            join lateral (
              select mid_price from veto.feature_snapshots f
              where f.symbol=s.symbol and f.event_ts<=s.event_ts and f.mid_price is not null
              order by f.event_ts desc limit 1
            ) f on true
            where s.model_version=$1
            order by s.event_ts
            """,
            model_version,
        )
        buckets: dict[str, dict[str, list[float]]] = {}
        for row in rows:
            verdict = row["verdict"]
            buckets.setdefault(verdict, {h: [] for h in HORIZONS})
            p0 = float(row["mid_price"] or 0)
            if p0 <= 0:
                continue
            for label, seconds in HORIZONS.items():
                future = await conn.fetchrow(
                    """select mid_price from veto.feature_snapshots
                    where symbol=$1 and event_ts >= $2 + ($3 || ' seconds')::interval and mid_price is not null
                    order by event_ts limit 1""",
                    row["symbol"], row["event_ts"], seconds,
                )
                if future and future["mid_price"]:
                    move_bps = abs((float(future["mid_price"]) - p0) / p0 * 10_000)
                    buckets[verdict][label].append(move_bps)
        metrics: dict[str, dict] = {}
        for verdict, horizons in buckets.items():
            metrics[verdict] = {}
            for label, values in horizons.items():
                values = sorted(values)
                n = len(values)
                metrics[verdict][label] = {
                    "n": n,
                    "mean_abs_move_bps": sum(values) / n if n else None,
                    "p90_abs_move_bps": values[min(n - 1, int(n * 0.9))] if n else None,
                }
        return {"model_version": model_version, "metrics": metrics}
    finally:
        await conn.close()


async def persist(dsn: str, result: dict):
    conn = await open_connection(dsn)
    try:
        await conn.execute(
            """insert into veto.backtest_runs(model_version,symbol_universe,start_ts,end_ts,metrics,config,status)
            values($1,array[]::text[],now()-interval '30 days',now(),$2::jsonb,$3::jsonb,'completed')""",
            result["model_version"], json.dumps(result["metrics"]), json.dumps({"type": "forward_abs_move_calibration", "horizons": HORIZONS}),
        )
    finally:
        await conn.close()


async def _main():
    dsn = os.environ["VETO_DB_URL"]
    result = await evaluate(dsn)
    await persist(dsn, result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    asyncio.run(_main())
