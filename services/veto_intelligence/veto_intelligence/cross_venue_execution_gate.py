from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from .cross_venue_portfolio import CrossVenuePortfolioAssessment
from .venue_router import VenueRoute


@dataclass(frozen=True)
class CrossVenueExecutionAdmission:
    action: str
    size_multiplier: Decimal
    reason: str

    def assert_new_risk_allowed(self) -> None:
        if self.action == "NO_TRADE":
            raise PermissionError(self.reason)
        if self.action == "REDUCE":
            raise PermissionError(f"Cross-venue risk requires proposal resize to {self.size_multiplier:.2f}x before execution. {self.reason}")


def build_cross_venue_admission(assessment: CrossVenuePortfolioAssessment) -> CrossVenueExecutionAdmission:
    reason = "; ".join(assessment.reasons) if assessment.reasons else "Cross-venue portfolio limits pass."
    return CrossVenueExecutionAdmission(assessment.action, assessment.size_multiplier, reason)


def assert_venue_route_matches(*, route: VenueRoute, adapter_name: str) -> None:
    if route.action != "ROUTE" or route.exchange is None:
        raise PermissionError(route.reason)
    if route.exchange.lower() != adapter_name.lower():
        raise PermissionError(f"Venue router selected {route.exchange}, but execution adapter is {adapter_name}.")
