from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable


@dataclass(frozen=True)
class ShadowWindow:
    trades: int
    net_pnl_usd: Decimal
    expectancy_bps: Decimal
    profit_factor: Decimal
    max_drawdown_pct: Decimal
    slippage_bps_p95: Decimal
    reconciliation_failures: int
    unprotected_position_incidents: int
    private_stream_incidents: int


@dataclass(frozen=True)
class PromotionVerdict:
    eligible: bool
    stage: str
    reasons: tuple[str, ...]
    max_live_risk_pct: Decimal
    max_live_leverage: int


def evaluate_shadow_promotion(windows: Iterable[ShadowWindow]) -> PromotionVerdict:
    rows=tuple(windows)
    reasons=[]
    if len(rows) < 3:
        reasons.append("Need at least three independent shadow windows.")
    trades=sum(x.trades for x in rows)
    if trades < 200:
        reasons.append(f"Only {trades} shadow trades; minimum is 200.")
    if any(x.net_pnl_usd <= 0 for x in rows):
        reasons.append("Every promotion window must be net profitable after execution costs.")
    if rows and min(x.expectancy_bps for x in rows) <= Decimal("0"):
        reasons.append("Positive cost-adjusted expectancy must survive every window.")
    if rows and min(x.profit_factor for x in rows) < Decimal("1.10"):
        reasons.append("Profit factor below 1.10 in at least one shadow window.")
    if rows and max(x.max_drawdown_pct for x in rows) > Decimal("4.0"):
        reasons.append("Shadow drawdown exceeds 4% promotion boundary.")
    if rows and max(x.slippage_bps_p95 for x in rows) > Decimal("12"):
        reasons.append("p95 slippage exceeds 12 bps.")
    if any(x.reconciliation_failures for x in rows):
        reasons.append("Reconciliation failures block promotion.")
    if any(x.unprotected_position_incidents for x in rows):
        reasons.append("Any unprotected-position incident blocks promotion.")
    if sum(x.private_stream_incidents for x in rows) > 2:
        reasons.append("Private execution stream reliability is below promotion boundary.")
    if reasons:
        return PromotionVerdict(False,"SHADOW",tuple(reasons),Decimal("0"),1)
    return PromotionVerdict(True,"TINY_LIVE",(),Decimal("0.10"),3)


def evaluate_tiny_live_promotion(*, trades:int, net_pnl_usd:Decimal, max_drawdown_pct:Decimal, incidents:int) -> PromotionVerdict:
    reasons=[]
    if trades < 100: reasons.append("Need at least 100 tiny-live trades.")
    if net_pnl_usd <= 0: reasons.append("Tiny-live net PnL must be positive after fees/funding/slippage.")
    if max_drawdown_pct > Decimal("2.0"): reasons.append("Tiny-live drawdown exceeds 2% boundary.")
    if incidents: reasons.append("Execution incidents block capital promotion.")
    if reasons: return PromotionVerdict(False,"TINY_LIVE",tuple(reasons),Decimal("0.10"),3)
    return PromotionVerdict(True,"CONTROLLED_LIVE",(),Decimal("0.25"),5)
