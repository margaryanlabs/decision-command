"""Opt-in, DB-backed scientific FORWARD PAPER worker on NEW VETO observations.

Zero order APIs, zero broker interaction, zero experimental model promotion.
Only a migrated Postgres research_forward_* namespace is written. Database
row locks serialize workers, unique observation/fill keys make runs restart
safe, and one transaction commits price+five portfolios+fills+equity points.
Disabled unless VETO_RESEARCH_FORWARD_ENABLED=1 and operator bootstraps a run.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
from datetime import datetime, timezone
from typing import Any

import asyncpg

from .db import _transaction_pool_dsn
from .research_h017_runner import h017_record_new_observation

from .research_forward_core import (
    FORWARD_PROTOCOL, STRATEGIES, ForwardModel,
    next_forward_step, validate_observation,
)

FORWARD_LOOP_SECONDS = 60
SOURCE_STATUS = "VETO_FEATURE_SNAPSHOTS_UNVERIFIED"
SQL_RUNS = """select run_key,symbol,status,starting_equity_usd,fee_bps,slippage_bps,
                    maximum_drawdown_pct,last_market_ts,precommitted_at,
                    observation_count
               from veto.research_forward_runs
              where status='ACTIVE'
              order by created_at,run_key
              for update skip locked"""


def _utc(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.tzinfo is None:
        raise ValueError("NAIVE_MARKET_TIMESTAMP")
    return value.astimezone(timezone.utc)


def _float(value: Any) -> float:
    return float(value) if value is not None else 0.


def _continuous_prices(rows: list[dict[str, Any]], now_ts: datetime) -> list[float]:
    """Only recent consecutive forward observations; never backfill unseen time."""
    rows = sorted(rows, key=lambda row: row["market_ts"])
    contiguous: list[float] = []
    prev: datetime | None = None
    for row in rows:
        ts = _utc(row["market_ts"])
        if prev is not None and (ts-prev).total_seconds()>240:
            contiguous.clear()
        if ts > now_ts:
            raise ValueError("FUTURE_ROW_IN_OBSERVATION_HISTORY")
        price = _float(row["reference_price"])
        if price <= 0:
            raise ValueError("INVALID_HISTORICAL_MARK")
        contiguous.append(price)
        prev = ts
    return contiguous[-64:]


async def research_forward_tick(pool: asyncpg.Pool, *, now: datetime | None = None) -> dict[str, int]:
    """Process at most ONE newly observed price per active run (not replay)."""
    wall = _utc(now or datetime.now(timezone.utc))
    counts = {"runs_checked":0,"observations":0,"virtual_fills":0,"stale":0}
    async with pool.acquire() as conn:
        async with conn.transaction():
            # A single transaction ensures that another worker never observes
            # model state updated without its corresponding observation event.
            runs = await conn.fetch(SQL_RUNS)
            for run in runs:
                counts["runs_checked"]+=1
                key = run["run_key"]
                latest = await conn.fetchrow(
                    """select event_ts,mid_price::float mid_price
                         from veto.feature_snapshots
                        where symbol=$1
                        order by event_ts desc limit 1""",
                    run["symbol"],
                )
                if latest is None:
                    counts["stale"]+=1
                    continue
                mark = _float(latest["mid_price"])
                event = _utc(latest["event_ts"])
                prev = _utc(run["last_market_ts"]) if run["last_market_ts"] else None
                accepted, why = validate_observation(
                    event_ts=event, now=wall, reference_price=mark, previous_ts=prev,
                )
                if not accepted:
                    if why not in ("REPLAYED_MARK",):
                        counts["stale"]+=1
                    continue
                # Absolutely no "forward" observation can predate our
                # operator's pre-commit; the first must be made *after* setup.
                if event <= _utc(run["precommitted_at"]):
                    continue
                # Keep the sampling cadence bounded at >=60s. Never catch up
                # a missed interval by replaying historical observations.
                if prev is not None and (event-prev).total_seconds()<60:
                    continue

                raw_models = await conn.fetch(
                    """select strategy,cash_usd,quantity,cost_basis_usd,fees_usd,
                              realized_pnl_usd,peak_equity_usd,pending_side,pending_at,halted
                         from veto.research_forward_models
                        where run_key=$1 for update""", key,
                )
                if {row["strategy"] for row in raw_models} != set(STRATEGIES):
                    raise RuntimeError("FORWARD_RUN_MODELS_INCOMPLETE")
                hist = await conn.fetch(
                    """select market_ts,reference_price from veto.research_forward_observations
                       where run_key=$1 order by market_ts desc limit 64""", key,
                )
                history = _continuous_prices([dict(row) for row in hist], event)
                # Build a signal with the new mark; no inference on unseen bars.
                if prev is None or (event-prev).total_seconds()>240:
                    history = []
                prices = (history+[mark])[-64:]
                await conn.execute(
                    """insert into veto.research_forward_observations(
                         run_key,market_ts,received_at,reference_price,age_at_observation_seconds,protocol)
                       values($1,$2,$3,$4,$5,$6)""",
                    key,event,wall,mark,round((wall-event).total_seconds(),3),FORWARD_PROTOCOL,
                )
                for row in raw_models:
                    model = ForwardModel(
                        strategy=row["strategy"],cash=_float(row["cash_usd"]),
                        quantity=_float(row["quantity"]),basis=_float(row["cost_basis_usd"]),
                        fees=_float(row["fees_usd"]),realized=_float(row["realized_pnl_usd"]),
                        peak_equity=_float(row["peak_equity_usd"]),
                        pending=row["pending_side"],pending_at=row["pending_at"],
                        halted=bool(row["halted"]),
                    )
                    step = next_forward_step(
                        model,prices=prices,event_ts=event,previous_ts=prev,
                        fee_bps=_float(run["fee_bps"]),
                        slippage_bps=_float(run["slippage_bps"]),
                        max_drawdown_pct=_float(run["maximum_drawdown_pct"]),
                    )
                    updated = step.model
                    await conn.execute(
                        """update veto.research_forward_models
                              set cash_usd=$3,quantity=$4,cost_basis_usd=$5,fees_usd=$6,
                                  realized_pnl_usd=$7,peak_equity_usd=$8,pending_side=$9,
                                  pending_at=$10,halted=$11,updated_at=now()
                            where run_key=$1 and strategy=$2""",
                        key,updated.strategy,round(updated.cash,10),round(updated.quantity,16),
                        round(updated.basis,10),round(updated.fees,10),
                        round(updated.realized,10),round(updated.peak_equity,10),
                        updated.pending,updated.pending_at,updated.halted,
                    )
                    if step.fill is not None:
                        f=step.fill
                        await conn.execute(
                            """insert into veto.research_forward_fills(
                                 run_key,strategy,filled_ts,signal_ts,side,
                                 reference_price,virtual_execution_price,quantity,
                                 notional_usd,fee_usd,realized_pnl_usd,fee_bps,slippage_bps)
                               values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)""",
                            key,updated.strategy,event,f.signal_ts,f.side,
                            round(f.reference_price,12),round(f.filled_price,12),
                            round(f.quantity,16),round(f.notional,10),
                            round(f.fee,10),round(f.realized,10),
                            _float(run["fee_bps"]),_float(run["slippage_bps"]),
                        )
                        counts["virtual_fills"]+=1
                    await conn.execute(
                        """insert into veto.research_forward_equity_points(
                             run_key,strategy,market_ts,equity_usd,cash_usd,
                             virtual_exposure_usd,drawdown_pct,fees_usd,halted)
                           values($1,$2,$3,$4,$5,$6,$7,$8,$9)""",
                        key,updated.strategy,event,round(step.equity,10),
                        round(updated.cash,10),round(updated.quantity*mark,10),
                        round(step.drawdown_pct,5),round(updated.fees,10),updated.halted,
                    )
                await conn.execute(
                    """update veto.research_forward_runs
                          set last_market_ts=$2,last_received_at=$3,
                              observation_count=observation_count+1,updated_at=now()
                        where run_key=$1""", key,event,wall,
                )
                # H017 is a distinct, preregistered pure-research protocol.
                # Nested Postgres SAVEPOINT: errors in optional science MUST NOT
                # roll back the parent 014 virtual account observation.
                if os.environ.get("VETO_RESEARCH_H017_ENABLED","0").strip()=="1":
                    try:
                        async with conn.transaction():
                            h017=await h017_record_new_observation(
                                conn,source_run_key=key,event_ts=event)
                        if h017["forecasted"] or h017["scored"] or h017["censored"]:
                            print(json.dumps({"service":"research-h017",
                                "status":"PROSPECTIVE_APPEND_ONLY","realTrading":False,
                                "experimentEnabled":True,**h017}))
                    except Exception as exc:
                        print(json.dumps({"service":"research-h017",
                            "status":"ISOLATED_DEGRADED","error":type(exc).__name__,
                            "detail":str(exc)[:220],"realTrading":False}))
                counts["observations"]+=1
    return counts


async def research_forward_loop(pool: asyncpg.Pool, *, interval_seconds: int = FORWARD_LOOP_SECONDS):
    if not 30 <= interval_seconds <= 900:
        raise ValueError("FORWARD_LOOP_INTERVAL_OUT_OF_RANGE")
    print(json.dumps({"service":"research-forward-paper","state":"SAMPLER_STARTED",
                      "protocol":FORWARD_PROTOCOL,"liveTrading":False}))
    while True:
        try:
            # A pooler under concurrent institutional workloads can starve a
            # low-priority connection. Bound the entire tick, not just a SQL
            # statement. Cancellation rolls back the research-only transaction.
            async with asyncio.timeout(25):
                outcome=await research_forward_tick(pool)
            print(json.dumps({"service":"research-forward-paper",
                              "state":"NEW_OBSERVATION" if outcome["observations"] else "WAITING_FOR_NEW_MARK",
                              "protocol":FORWARD_PROTOCOL,
                              "sourceAuthentic":False,"liveTrading":False,**outcome}))
        except asyncio.CancelledError:
            raise
        except TimeoutError:
            print(json.dumps({"service":"research-forward-paper",
                              "state":"DB_POOL_STARVED","timeout_seconds":25,
                              "protocol":FORWARD_PROTOCOL,"liveTrading":False}))
        except Exception as exc:
            print(json.dumps({"service":"research-forward-paper","state":"DEGRADED",
                              "error":type(exc).__name__,"detail":str(exc)[:300]}))
        await asyncio.sleep(interval_seconds)


async def bootstrap_run(
    conn: asyncpg.Connection, *, run_key: str, symbol: str,
    capital_usd: float=1000., fee_bps: float=10., slippage_bps: float=5.,
) -> bool:
    """Explicit operator-only setup; no retrospective warmup or visibility."""
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{7,99}",run_key):
        raise ValueError("INVALID_RUN_KEY")
    if symbol not in ("BTC","ETH","SOL"):
        raise ValueError("INVALID_SYMBOL")
    if not (100<=capital_usd<=1_000_000 and 0<=fee_bps<=200 and 0<=slippage_bps<=200):
        raise ValueError("INVALID_EXPERIMENT_BUDGET")
    async with conn.transaction():
        result=await conn.execute(
            """insert into veto.research_forward_runs(
                 run_key,symbol,label,starting_equity_usd,fee_bps,slippage_bps)
               values($1,$2,'VETO RESEARCH FORWARD / V1', $3,$4,$5)
               on conflict(run_key) do nothing""",
            run_key,symbol,capital_usd,fee_bps,slippage_bps,
        )
        if result!="INSERT 0 1":
            return False
        for name in STRATEGIES:
            await conn.execute(
                """insert into veto.research_forward_models(
                     run_key,strategy,cash_usd,peak_equity_usd)
                   values($1,$2,$3,$3)""", run_key,name,capital_usd,
            )
        return True


async def _operator_main() -> None:
    parser=argparse.ArgumentParser(description="VETO opt-in, isolated research-forward paper engine")
    parser.add_argument("--bootstrap",action="store_true",
                        help="Explicitly register an experiment from NOW; never backfill")
    parser.add_argument("--run-key",default="VETO_BTC_FORWARD_V1")
    parser.add_argument("--symbol",choices=("BTC","ETH","SOL"),default="BTC")
    parser.add_argument("--capital-usd",type=float,default=1000.)
    parser.add_argument("--fee-bps",type=float,default=10.)
    parser.add_argument("--slippage-bps",type=float,default=5.)
    args=parser.parse_args()
    if os.environ.get("VETO_RESEARCH_FORWARD_ENABLED")!="1":
        raise SystemExit("Research forward is OFF. Explicit VETO_RESEARCH_FORWARD_ENABLED=1 required.")
    dsn=os.environ.get("VETO_DB_URL","")
    if not dsn:
        raise SystemExit("VETO_DB_URL is required")
    runtime_dsn,tx_mode=_transaction_pool_dsn(dsn)
    pool=await asyncpg.create_pool(runtime_dsn,min_size=1,max_size=1,
        statement_cache_size=0 if tx_mode else 100,command_timeout=20)
    try:
        if args.bootstrap:
            async with pool.acquire() as conn:
                created=await bootstrap_run(conn,run_key=args.run_key,symbol=args.symbol,
                    capital_usd=args.capital_usd,fee_bps=args.fee_bps,
                    slippage_bps=args.slippage_bps)
            print(json.dumps({"bootstrapCreated":created,"runKey":args.run_key,
                              "publiclyVisible":False,"liveTrading":False}))
        else:
            await research_forward_loop(pool)
    finally:
        await pool.close()


if __name__=="__main__":
    asyncio.run(_operator_main())
