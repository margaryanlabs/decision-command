from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

MarginAction = Literal["HOLD", "DELEVERAGE", "TRANSFER_REQUIRED"]


@dataclass(frozen=True)
class VenueMarginState:
    exchange: str
    equity_usd: Decimal
    available_usd: Decimal
    margin_balance_usd: Decimal
    gross_notional_usd: Decimal
    min_liquidation_distance_fraction: Decimal | None

    @property
    def margin_utilization(self) -> Decimal:
        if self.margin_balance_usd <= 0:
            return Decimal("1")
        used = max(Decimal("0"), self.margin_balance_usd - self.available_usd)
        return min(Decimal("1"), used / self.margin_balance_usd)


@dataclass(frozen=True)
class VenueMarginRecommendation:
    exchange: str
    action: MarginAction
    deleverage_usd: Decimal
    target_margin_utilization: Decimal
    reason: str


@dataclass(frozen=True)
class MarginOptimization:
    recommendations: tuple[VenueMarginRecommendation, ...]
    global_equity_usd: Decimal
    global_gross_notional_usd: Decimal
    global_effective_leverage: Decimal


def optimize_margin(
    states: Sequence[VenueMarginState],
    *,
    target_margin_utilization: Decimal = Decimal("0.55"),
    warning_margin_utilization: Decimal = Decimal("0.70"),
    critical_liquidation_distance: Decimal = Decimal("0.06"),
) -> MarginOptimization:
    equity = sum((max(Decimal("0"), x.equity_usd) for x in states), Decimal("0"))
    gross = sum((max(Decimal("0"), x.gross_notional_usd) for x in states), Decimal("0"))
    recs: list[VenueMarginRecommendation] = []
    for state in states:
        util = state.margin_utilization
        liq = state.min_liquidation_distance_fraction
        danger = liq is not None and liq < critical_liquidation_distance
        if util <= warning_margin_utilization and not danger:
            recs.append(VenueMarginRecommendation(state.exchange,"HOLD",Decimal("0"),target_margin_utilization,"Venue margin is within safe bounds."))
            continue
        if state.margin_balance_usd <= 0:
            recs.append(VenueMarginRecommendation(state.exchange,"TRANSFER_REQUIRED",Decimal("0"),target_margin_utilization,"Margin balance is unavailable or non-positive; fail closed."))
            continue
        desired_used = state.margin_balance_usd * target_margin_utilization
        current_used = max(Decimal("0"), state.margin_balance_usd - state.available_usd)
        excess_used = max(Decimal("0"), current_used - desired_used)
        # Approximate deleverage needed from the venue's current leverage relationship.
        venue_leverage = state.gross_notional_usd / max(state.equity_usd, Decimal("1"))
        deleverage = min(state.gross_notional_usd, excess_used * max(Decimal("1"), venue_leverage))
        if danger:
            deleverage = max(deleverage, state.gross_notional_usd * Decimal("0.25"))
        recs.append(VenueMarginRecommendation(state.exchange,"DELEVERAGE",deleverage,target_margin_utilization,
            f"margin_utilization={util:.4f}; liquidation_distance={liq if liq is not None else 'unknown'}"))
    return MarginOptimization(tuple(recs),equity,gross,gross/equity if equity>0 else Decimal("Infinity"))
