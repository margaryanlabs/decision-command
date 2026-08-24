from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum


CROSS_VENUE_SAGA_VERSION = "cross-venue-saga-v1"


class SagaState(StrEnum):
    PLANNED = "PLANNED"
    EXECUTING = "EXECUTING"
    PARTIALLY_FILLED = "PARTIALLY_FILLED"
    HEDGED = "HEDGED"
    COMPLETED = "COMPLETED"
    COMPENSATING = "COMPENSATING"
    HALTED = "HALTED"


class CompensationAction(StrEnum):
    NONE = "NONE"
    CANCEL_REMAINDER = "CANCEL_REMAINDER"
    HEDGE_EXCESS = "HEDGE_EXCESS"
    FLATTEN_EXPOSURE = "FLATTEN_EXPOSURE"
    HALT_AND_RECONCILE = "HALT_AND_RECONCILE"


@dataclass(slots=True, frozen=True)
class VenueLegState:
    venue: str
    planned_notional_usd: Decimal
    filled_notional_usd: Decimal
    open_order: bool
    venue_healthy: bool
    reconciliation_ok: bool
    protective_stop_verified: bool

    @property
    def remaining_notional_usd(self) -> Decimal:
        return max(Decimal("0"), self.planned_notional_usd - self.filled_notional_usd)


@dataclass(slots=True, frozen=True)
class SagaAssessment:
    state: SagaState
    compensation: CompensationAction
    filled_notional_usd: Decimal
    remaining_notional_usd: Decimal
    exposure_fraction: Decimal
    allow_new_venue_orders: bool
    reason_codes: tuple[str, ...]
    version: str = CROSS_VENUE_SAGA_VERSION


def evaluate_cross_venue_saga(
    *,
    requested_notional_usd: Decimal,
    legs: tuple[VenueLegState, ...],
    maximum_unhedged_fraction: Decimal = Decimal("0.20"),
) -> SagaAssessment:
    if requested_notional_usd <= 0:
        raise ValueError("requested_notional_usd must be positive")
    if not (Decimal("0") <= maximum_unhedged_fraction <= Decimal("1")):
        raise ValueError("maximum_unhedged_fraction must be between 0 and 1")
    if not legs:
        return SagaAssessment(
            SagaState.HALTED,
            CompensationAction.HALT_AND_RECONCILE,
            Decimal("0"),
            requested_notional_usd,
            Decimal("0"),
            False,
            ("NO_VENUE_LEGS",),
        )
    if len({leg.venue for leg in legs}) != len(legs):
        return SagaAssessment(
            SagaState.HALTED,
            CompensationAction.HALT_AND_RECONCILE,
            Decimal("0"),
            requested_notional_usd,
            Decimal("0"),
            False,
            ("DUPLICATE_VENUE_LEG",),
        )

    reasons: list[str] = []
    filled = Decimal("0")
    remaining = Decimal("0")

    for leg in legs:
        if leg.planned_notional_usd < 0 or leg.filled_notional_usd < 0:
            raise ValueError("venue notionals cannot be negative")
        if leg.filled_notional_usd > leg.planned_notional_usd:
            reasons.append(f"OVERFILL_{leg.venue.upper()}")
        if not leg.reconciliation_ok:
            reasons.append(f"RECONCILIATION_FAILED_{leg.venue.upper()}")
        if leg.filled_notional_usd > 0 and not leg.protective_stop_verified:
            reasons.append(f"UNPROTECTED_EXPOSURE_{leg.venue.upper()}")
        filled += min(leg.filled_notional_usd, leg.planned_notional_usd)
        remaining += leg.remaining_notional_usd

    exposure_fraction = min(Decimal("1"), filled / requested_notional_usd)

    hard_failure = any(
        code.startswith("OVERFILL_")
        or code.startswith("RECONCILIATION_FAILED_")
        or code.startswith("UNPROTECTED_EXPOSURE_")
        for code in reasons
    )
    if hard_failure:
        return SagaAssessment(
            SagaState.HALTED,
            CompensationAction.FLATTEN_EXPOSURE,
            filled,
            remaining,
            exposure_fraction,
            False,
            tuple(reasons),
        )

    unhealthy_open = [leg for leg in legs if leg.open_order and not leg.venue_healthy]
    healthy_open = [leg for leg in legs if leg.open_order and leg.venue_healthy]

    if filled >= requested_notional_usd and remaining == 0:
        return SagaAssessment(
            SagaState.COMPLETED,
            CompensationAction.NONE,
            filled,
            remaining,
            exposure_fraction,
            False,
            (),
        )

    if unhealthy_open:
        reasons.extend(f"VENUE_DEGRADED_{leg.venue.upper()}" for leg in unhealthy_open)
        if exposure_fraction > maximum_unhedged_fraction:
            return SagaAssessment(
                SagaState.COMPENSATING,
                CompensationAction.HEDGE_EXCESS,
                filled,
                remaining,
                exposure_fraction,
                False,
                tuple(reasons),
            )
        return SagaAssessment(
            SagaState.COMPENSATING,
            CompensationAction.CANCEL_REMAINDER,
            filled,
            remaining,
            exposure_fraction,
            False,
            tuple(reasons),
        )

    if filled > 0 and remaining > 0:
        if exposure_fraction > maximum_unhedged_fraction and not healthy_open:
            return SagaAssessment(
                SagaState.COMPENSATING,
                CompensationAction.HEDGE_EXCESS,
                filled,
                remaining,
                exposure_fraction,
                False,
                ("PARTIAL_FILL_WITHOUT_ACTIVE_SAFE_REMAINDER",),
            )
        return SagaAssessment(
            SagaState.PARTIALLY_FILLED,
            CompensationAction.NONE,
            filled,
            remaining,
            exposure_fraction,
            bool(healthy_open),
            (),
        )

    if filled == 0 and healthy_open:
        return SagaAssessment(
            SagaState.EXECUTING,
            CompensationAction.NONE,
            filled,
            remaining,
            exposure_fraction,
            True,
            (),
        )

    return SagaAssessment(
        SagaState.HALTED,
        CompensationAction.HALT_AND_RECONCILE,
        filled,
        remaining,
        exposure_fraction,
        False,
        ("NO_PROGRESS_AND_NO_SAFE_ACTIVE_ORDER",),
    )
