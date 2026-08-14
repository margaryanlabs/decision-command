from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable, Literal

from .cross_venue_portfolio import CrossVenuePortfolioAssessment, VenuePositionState

CascadeAction = Literal["ALLOW", "HALT_NEW_RISK", "FLATTEN"]


@dataclass(frozen=True)
class CascadeDecision:
    action: CascadeAction
    severity: Decimal
    reason: str


def evaluate_cascade(
    *,
    portfolio: CrossVenuePortfolioAssessment,
    positions: Iterable[VenuePositionState],
    halt_liquidation_distance: Decimal = Decimal("0.07"),
    flatten_liquidation_distance: Decimal = Decimal("0.035"),
    halt_pressure: Decimal = Decimal("1.0"),
    flatten_pressure: Decimal = Decimal("1.8"),
) -> CascadeDecision:
    positions = tuple(positions)
    close_positions = 0
    critical_positions = 0
    for p in positions:
        d = p.liquidation_distance_fraction
        if d is None:
            continue
        if d <= halt_liquidation_distance:
            close_positions += 1
        if d <= flatten_liquidation_distance:
            critical_positions += 1

    pressure = portfolio.correlated_liquidation_pressure
    if critical_positions >= 2 or pressure >= flatten_pressure:
        severity = max(Decimal(critical_positions), pressure)
        return CascadeDecision("FLATTEN", severity, "Cross-venue liquidation cascade risk is critical; flatten protected positions in controlled priority order.")
    if close_positions >= 2 or pressure >= halt_pressure or portfolio.margin_utilization >= Decimal("0.75"):
        severity = max(Decimal(close_positions), pressure, portfolio.margin_utilization)
        return CascadeDecision("HALT_NEW_RISK", severity, "Cross-venue liquidation pressure is elevated; halt all new risk until the portfolio normalizes.")
    return CascadeDecision("ALLOW", Decimal("0"), "No cross-venue liquidation cascade condition detected.")
