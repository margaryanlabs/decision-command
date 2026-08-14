from __future__ import annotations

import json
from decimal import Decimal
from typing import Mapping

import asyncpg

from .execution import OrderIntent
from .portfolio_risk_engine import PortfolioAssessment, PortfolioLimits, PositionRisk, assess_portfolio


def infer_factor(symbol: str) -> str:
    s = symbol.upper()
    if s.startswith(("BTC", "ETH", "SOL", "BNB", "XRP", "ADA", "DOGE", "AVAX", "LINK")):
        return "CRYPTO_BETA"
    if s.startswith(("XAU", "GOLD", "GC")):
        return "GOLD"
    return f"SYMBOL:{s}"


class PortfolioRiskGovernor:
    """Build a portfolio assessment from durable venue truth before new risk.

    Missing correlation observations are treated as unknown/zero in the numerical
    covariance proxy, while same-factor concentration remains an independent guard.
    This avoids inventing correlations that the dataset has not yet measured.
    """

    def __init__(self, pool: asyncpg.Pool, *, limits: PortfolioLimits = PortfolioLimits()):
        self.pool = pool
        self.limits = limits

    async def assess(
        self,
        *,
        session_id: str,
        exchange: str,
        equity_usd: Decimal,
        intent: OrderIntent,
        reference_price: Decimal,
        decision_id: str | None = None,
    ) -> PortfolioAssessment:
        if intent.stop_loss is None:
            raise PermissionError("portfolio risk assessment requires a stop loss")
        proposed_notional = abs(intent.quantity * reference_price)
        proposed_risk = abs(reference_price - intent.stop_loss) * intent.quantity
        proposed = PositionRisk(
            symbol=intent.symbol,
            side="LONG" if intent.side == "BUY" else "SHORT",
            notional_usd=proposed_notional,
            risk_usd=abs(proposed_risk),
            factor=infer_factor(intent.symbol),
        )
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                """select symbol,side,notional_usd from veto.session_open_position_risk
                   where session_id=$1::uuid and exchange=$2""",
                session_id,
                exchange,
            )
            corr_rows = await conn.fetch(
                """select symbol_a,symbol_b,correlation from veto.shadow_symbol_correlations
                   where exchange=$1 and (symbol_a=$2 or symbol_b=$2 or symbol_a in (
                     select symbol from veto.session_open_position_risk where session_id=$3::uuid and exchange=$1
                   ) or symbol_b in (
                     select symbol from veto.session_open_position_risk where session_id=$3::uuid and exchange=$1
                   ))""",
                exchange,
                intent.symbol,
                session_id,
            )
        # For existing positions we deliberately use a conservative 1% stop-risk proxy
        # when their original stop distance is unavailable from the position snapshot.
        existing = [
            PositionRisk(
                symbol=str(r["symbol"]),
                side="LONG" if str(r["side"]).upper() == "LONG" else "SHORT",
                notional_usd=abs(Decimal(str(r["notional_usd"] or 0))),
                risk_usd=abs(Decimal(str(r["notional_usd"] or 0))) * Decimal("0.01"),
                factor=infer_factor(str(r["symbol"])),
            )
            for r in rows
            if Decimal(str(r["notional_usd"] or 0)) > 0
        ]
        correlations: dict[tuple[str, str], Decimal] = {}
        for r in corr_rows:
            if r["correlation"] is not None:
                correlations[(str(r["symbol_a"]), str(r["symbol_b"]))] = Decimal(str(r["correlation"]))
        assessment = assess_portfolio(
            equity_usd=equity_usd,
            existing=existing,
            proposed=proposed,
            correlations=correlations,
            limits=self.limits,
        )
        await self.persist(
            session_id=session_id,
            decision_id=decision_id,
            exchange=exchange,
            symbol=intent.symbol,
            assessment=assessment,
            existing=existing,
            proposed=proposed,
            correlations=correlations,
        )
        return assessment

    async def persist(
        self,
        *,
        session_id: str,
        decision_id: str | None,
        exchange: str,
        symbol: str,
        assessment: PortfolioAssessment,
        existing: list[PositionRisk],
        proposed: PositionRisk,
        correlations: Mapping[tuple[str, str], Decimal],
    ) -> None:
        inputs = json.dumps({
            "existing": [
                {"symbol": p.symbol, "side": p.side, "notional_usd": str(p.notional_usd), "risk_usd": str(p.risk_usd), "factor": p.factor}
                for p in existing
            ],
            "proposed": {"symbol": proposed.symbol, "side": proposed.side, "notional_usd": str(proposed.notional_usd), "risk_usd": str(proposed.risk_usd), "factor": proposed.factor},
            "correlations": {f"{a}|{b}": str(v) for (a, b), v in correlations.items()},
        })
        async with self.pool.acquire() as conn:
            await conn.execute(
                """insert into veto.portfolio_risk_snapshots(
                     session_id,decision_id,exchange,symbol,action,size_multiplier,gross_exposure_multiple,
                     net_exposure_multiple,portfolio_risk_fraction,expected_shortfall_fraction,max_symbol_fraction,
                     max_factor_fraction,max_correlated_overlap,reasons,inputs)
                   values($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15::jsonb)""",
                session_id,
                decision_id,
                exchange,
                symbol,
                assessment.action,
                assessment.size_multiplier,
                assessment.gross_exposure_multiple,
                assessment.net_exposure_multiple,
                assessment.portfolio_risk_fraction,
                assessment.expected_shortfall_fraction,
                assessment.max_symbol_fraction,
                assessment.max_factor_fraction,
                assessment.max_correlated_overlap,
                json.dumps(list(assessment.reasons)),
                inputs,
            )
