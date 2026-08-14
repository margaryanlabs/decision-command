from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable


@dataclass(frozen=True)
class VenueCandidate:
    exchange: str
    fee_bps: Decimal
    funding_bps: Decimal
    spread_bps: Decimal
    expected_slippage_bps: Decimal
    depth_score: Decimal
    health_score: Decimal
    margin_utilization: Decimal
    effective_leverage: Decimal
    liquidation_pressure: Decimal


@dataclass(frozen=True)
class VenueRoute:
    exchange: str | None
    action: str
    score: Decimal
    expected_cost_bps: Decimal | None
    reason: str


def route_venue(
    candidates: Iterable[VenueCandidate],
    *,
    max_margin_utilization: Decimal = Decimal("0.65"),
    max_effective_leverage: Decimal = Decimal("4"),
    min_health_score: Decimal = Decimal("0.75"),
    max_liquidation_pressure: Decimal = Decimal("1.25"),
) -> VenueRoute:
    ranked: list[tuple[Decimal, Decimal, VenueCandidate]] = []
    rejected: list[str] = []
    for c in candidates:
        if c.health_score < min_health_score:
            rejected.append(f"{c.exchange}: degraded health")
            continue
        if c.margin_utilization > max_margin_utilization:
            rejected.append(f"{c.exchange}: margin utilization too high")
            continue
        if c.effective_leverage > max_effective_leverage:
            rejected.append(f"{c.exchange}: effective leverage too high")
            continue
        if c.liquidation_pressure > max_liquidation_pressure:
            rejected.append(f"{c.exchange}: liquidation pressure too high")
            continue
        total_cost = c.fee_bps + c.funding_bps + c.spread_bps + c.expected_slippage_bps
        depth = max(Decimal("0"), min(Decimal("1"), c.depth_score))
        health = max(Decimal("0"), min(Decimal("1"), c.health_score))
        load_penalty = c.margin_utilization * Decimal("8") + max(Decimal("0"), c.effective_leverage - Decimal("1")) * Decimal("1.5")
        liq_penalty = c.liquidation_pressure * Decimal("4")
        quality_bonus = depth * Decimal("4") + health * Decimal("3")
        score = quality_bonus - total_cost - load_penalty - liq_penalty
        ranked.append((score, total_cost, c))
    if not ranked:
        reason = "No venue passes health/margin/leverage/liquidation gates."
        if rejected:
            reason += " " + "; ".join(rejected)
        return VenueRoute(None, "NO_TRADE", Decimal("0"), None, reason)
    ranked.sort(key=lambda x: x[0], reverse=True)
    score, cost, best = ranked[0]
    return VenueRoute(best.exchange, "ROUTE", score, cost, f"Selected {best.exchange} by net execution quality after cost and account-risk penalties.")
