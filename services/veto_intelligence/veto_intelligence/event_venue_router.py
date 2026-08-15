from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable

from .event_execution_calibration import EventExecutionCalibration
from .event_execution_model import EventExecutionInputs, assess_event_execution
from .event_regime_classifier import EventType


@dataclass(frozen=True)
class EventVenueCandidate:
    exchange: str
    event_type: EventType
    symbol: str
    liquidity_bucket: str
    expected_gross_edge_bps: Decimal
    normal_round_trip_cost_bps: Decimal
    observed_spread_bps: Decimal
    normal_spread_bps: Decimal
    observed_depth_ratio: Decimal
    expected_fill_probability: Decimal
    expected_partial_fill_fraction: Decimal
    stop_distance_bps: Decimal
    observed_gap_bps: Decimal
    calibration: EventExecutionCalibration | None = None
    holdout_easing_approved: bool = False


@dataclass(frozen=True)
class EventVenueRoute:
    exchange: str | None
    action: str
    stressed_net_edge_bps: Decimal
    size_multiplier: Decimal
    reason: str


def route_event_venue(candidates: Iterable[EventVenueCandidate]) -> EventVenueRoute:
    ranked: list[tuple[Decimal, Decimal, EventVenueCandidate, str]] = []
    rejected: list[str] = []
    for c in candidates:
        calibration = c.calibration
        assessment = assess_event_execution(
            EventExecutionInputs(
                event_type=c.event_type,
                expected_gross_edge_bps=c.expected_gross_edge_bps,
                normal_round_trip_cost_bps=c.normal_round_trip_cost_bps,
                observed_spread_bps=c.observed_spread_bps,
                normal_spread_bps=c.normal_spread_bps,
                observed_depth_ratio=c.observed_depth_ratio,
                expected_fill_probability=c.expected_fill_probability,
                expected_partial_fill_fraction=c.expected_partial_fill_fraction,
                stop_distance_bps=c.stop_distance_bps,
                observed_gap_bps=c.observed_gap_bps,
            ),
            calibration_cost_adjustment=(calibration.cost_multiplier_adjustment if calibration else Decimal("1")),
            calibration_fill_adjustment=(calibration.fill_haircut_adjustment if calibration else Decimal("1")),
            calibration_gap_buffer_bps=(calibration.gap_buffer_bps if calibration else Decimal("0")),
            calibration_easing_approved=c.holdout_easing_approved,
        )
        if assessment.action == "NO_TRADE":
            rejected.append(f"{c.exchange}: {'; '.join(assessment.reasons) or 'event execution gate rejected'}")
            continue
        rank_score = assessment.stressed_net_edge_bps * max(Decimal("0"), assessment.effective_fill_probability)
        ranked.append((rank_score, assessment.size_multiplier, c, assessment.action))

    if not ranked:
        reason = "No venue survives event-specific execution stress."
        if rejected:
            reason += " " + "; ".join(rejected)
        return EventVenueRoute(None, "NO_TRADE", Decimal("0"), Decimal("0"), reason)

    ranked.sort(key=lambda x: (x[0], x[1]), reverse=True)
    score, size_multiplier, best, action = ranked[0]
    return EventVenueRoute(
        best.exchange,
        "ROUTE" if action == "ALLOW" else "REDUCE",
        score,
        size_multiplier,
        f"Selected {best.exchange} by calibrated event execution survivability; route score is stressed net edge weighted by fill probability.",
    )
