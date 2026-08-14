from __future__ import annotations

import json
from dataclasses import asdict
from decimal import Decimal
from typing import Mapping

import asyncpg

from .cross_venue_portfolio import VenueAccountState, VenuePositionState, CrossVenuePortfolioAssessment, assess_cross_venue_portfolio


class CrossVenuePortfolioGovernor:
    def __init__(self, pool: asyncpg.Pool):
        self.pool = pool

    async def assess(self, *, session_id: str | None, correlations: Mapping[tuple[str, str], Decimal] | None = None) -> CrossVenuePortfolioAssessment:
        async with self.pool.acquire() as conn:
            account_rows = await conn.fetch(
                """select distinct on (exchange) exchange,equity_usd,available_balance_usd,margin_balance_usd,observed_at
                   from veto.execution_account_snapshots
                   order by exchange,observed_at desc"""
            )
            position_rows = await conn.fetch(
                """select distinct on (exchange,symbol) exchange,symbol,side,qty,mark_price,liquidation_price,unrealized_pnl_usd,observed_at
                   from veto.execution_position_snapshots
                   where qty <> 0
                   order by exchange,symbol,observed_at desc"""
            )
        accounts = [
            VenueAccountState(
                exchange=str(r['exchange']),
                equity_usd=Decimal(str(r['equity_usd'] or 0)),
                available_usd=Decimal(str(r['available_balance_usd'] or 0)),
                margin_balance_usd=Decimal(str(r['margin_balance_usd'] or r['equity_usd'] or 0)),
            ) for r in account_rows
        ]
        positions = []
        for r in position_rows:
            qty = abs(Decimal(str(r['qty'] or 0)))
            mark = Decimal(str(r['mark_price'] or 0))
            positions.append(VenuePositionState(
                exchange=str(r['exchange']), symbol=str(r['symbol']), side=str(r['side']),
                notional_usd=qty * mark, mark_price=mark,
                liquidation_price=Decimal(str(r['liquidation_price'])) if r['liquidation_price'] is not None else None,
                unrealized_pnl_usd=Decimal(str(r['unrealized_pnl_usd'] or 0)),
            ))
        result = assess_cross_venue_portfolio(accounts=accounts, positions=positions, correlations=correlations)
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.cross_venue_portfolio_snapshots(
                     session_id,total_equity_usd,total_available_usd,gross_exposure_usd,net_exposure_usd,effective_leverage,
                     margin_utilization,min_liquidation_distance_fraction,correlated_liquidation_pressure,action,size_multiplier,
                     reasons,account_state,position_state)
                   values($1::uuid,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb)""",
                session_id,result.total_equity_usd,result.total_available_usd,result.gross_exposure_usd,result.net_exposure_usd,
                result.effective_leverage,result.margin_utilization,result.min_liquidation_distance_fraction,
                result.correlated_liquidation_pressure,result.action,result.size_multiplier,json.dumps(result.reasons),
                json.dumps([asdict(a) for a in accounts], default=str),json.dumps([asdict(p) for p in positions], default=str),
            )
        return result
