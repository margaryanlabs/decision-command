from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone

import asyncpg

from .fund_intelligence import FundPosition, FundState, assess_fund_risk
from .fund_factor_map import factor_profile


async def recompute_fund_snapshots(pool: asyncpg.Pool) -> int:
    async with pool.acquire() as conn:
        funds = await conn.fetch(
            """select fund_id, sum(equity_usd)::float as equity_usd
               from veto.fund_accounts where active=true
               group by fund_id"""
        )
    written=0
    for fund in funds:
        fund_id=fund["fund_id"]
        equity=float(fund["equity_usd"] or 0.0)
        if equity <= 0:
            continue
        async with pool.acquire() as conn:
            rows=await conn.fetch(
                """select distinct on(account_id,strategy_id,instrument_id)
                         account_id,strategy_id,trader_ref,instrument_id,
                         signed_notional_usd::float as signed_notional_usd,
                         factor_exposures,observed_at
                   from veto.fund_positions
                   where fund_id=$1
                   order by account_id,strategy_id,instrument_id,observed_at desc""",
                fund_id,
            )
        positions=[]
        observed_at=None
        for row in rows:
            explicit=dict(row["factor_exposures"] or {})
            exposures=explicit or dict(factor_profile(str(row["instrument_id"])).exposures)
            positions.append(FundPosition(
                account_id=str(row["account_id"]),strategy_id=str(row["strategy_id"]),
                trader_id=str(row["trader_ref"]) if row["trader_ref"] else None,
                instrument_id=str(row["instrument_id"]),
                signed_notional_usd=float(row["signed_notional_usd"]),factor_exposures=exposures,
            ))
            ts=row["observed_at"]
            if observed_at is None or ts>observed_at: observed_at=ts
        if not positions:
            continue
        assessment=assess_fund_risk(FundState(equity_usd=equity,positions=tuple(positions)))
        payload=[{
            "factor":r.factor,"net_exposure":r.net_exposure,"gross_exposure":r.gross_exposure,
            "contributing_strategies":r.contributing_strategies,"contributing_accounts":r.contributing_accounts,
            "largest_strategy_share":r.largest_strategy_share,"hidden_crowding":r.hidden_crowding,
        } for r in assessment.factor_concentrations]
        async with pool.acquire() as conn:
            await conn.execute(
                """insert into veto.fund_risk_snapshots(
                     fund_id,observed_at,fund_equity_usd,gross_leverage,state,
                     factor_concentrations,warnings,hard_limits,methodology_version)
                   values($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,'fund-intelligence-v1')""",
                fund_id,observed_at or datetime.now(timezone.utc),equity,assessment.gross_leverage,
                assessment.state,json.dumps(payload),json.dumps(list(assessment.warnings)),json.dumps(list(assessment.hard_limits)),
            )
        written+=1
    return written


async def fund_intelligence_loop(pool:asyncpg.Pool,*,interval_seconds:int=60)->None:
    while True:
        try:
            await recompute_fund_snapshots(pool)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"fund-intelligence error: {exc}")
        await asyncio.sleep(interval_seconds)
