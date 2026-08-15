from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

EventType = Literal[
    "NORMAL",
    "CPI",
    "FOMC",
    "NFP",
    "LIQUIDATION_CASCADE",
    "VENUE_OUTAGE",
    "FUNDING_SHOCK",
    "OTHER_SHOCK",
]
RobustnessDecision = Literal["PASS", "WATCH", "BLOCK"]


@dataclass(frozen=True)
class EventOutcome:
    event_type: EventType
    return_bps: Decimal


@dataclass(frozen=True)
class EventRegimeAssessment:
    decision: RobustnessDecision
    sample_size: int
    normal_n: int
    shock_n: int
    overall_mean_bps: Decimal
    normal_mean_bps: Decimal
    shock_mean_bps: Decimal | None
    shock_profit_share: Decimal
    dominant_event_type: str | None
    reason: str


def _mean(values: Sequence[Decimal]) -> Decimal:
    return sum(values, Decimal("0")) / Decimal(len(values)) if values else Decimal("0")


def assess_event_regime_robustness(
    outcomes: Sequence[EventOutcome],
    *,
    min_total: int = 120,
    min_normal: int = 60,
    min_shock: int = 12,
    min_normal_edge_bps: Decimal = Decimal("0.50"),
    max_shock_profit_share: Decimal = Decimal("0.70"),
) -> EventRegimeAssessment:
    if len(outcomes) < min_total:
        return EventRegimeAssessment("WATCH", len(outcomes), 0, 0, Decimal("0"), Decimal("0"), None, Decimal("0"), None, "insufficient total event-regime sample")

    normal = [o.return_bps for o in outcomes if o.event_type == "NORMAL"]
    shock_rows = [o for o in outcomes if o.event_type != "NORMAL"]
    shock = [o.return_bps for o in shock_rows]
    overall_mean = _mean([o.return_bps for o in outcomes])
    normal_mean = _mean(normal)
    shock_mean = _mean(shock) if shock else None

    if len(normal) < min_normal:
        return EventRegimeAssessment("WATCH", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, Decimal("0"), None, "insufficient normal-market evidence")

    positive_total = sum((max(o.return_bps, Decimal("0")) for o in outcomes), Decimal("0"))
    positive_shock = sum((max(o.return_bps, Decimal("0")) for o in shock_rows), Decimal("0"))
    shock_profit_share = positive_shock / positive_total if positive_total > 0 else Decimal("0")

    by_event: dict[str, Decimal] = {}
    for row in shock_rows:
        by_event[row.event_type] = by_event.get(row.event_type, Decimal("0")) + max(row.return_bps, Decimal("0"))
    dominant_event = max(by_event, key=by_event.get) if by_event else None

    if overall_mean > 0 and normal_mean <= 0:
        return EventRegimeAssessment("BLOCK", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, shock_profit_share, dominant_event, "positive aggregate edge disappears in normal markets")

    if shock_profit_share >= max_shock_profit_share and len(shock) >= min_shock:
        return EventRegimeAssessment("BLOCK", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, shock_profit_share, dominant_event, "too much positive PnL is concentrated in rare shock events")

    if normal_mean < min_normal_edge_bps:
        return EventRegimeAssessment("WATCH", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, shock_profit_share, dominant_event, "normal-market edge buffer is too thin for promotion")

    if shock and len(shock) < min_shock:
        return EventRegimeAssessment("WATCH", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, shock_profit_share, dominant_event, "insufficient shock-event evidence to establish robustness")

    return EventRegimeAssessment("PASS", len(outcomes), len(normal), len(shock), overall_mean, normal_mean, shock_mean, shock_profit_share, dominant_event, "edge is not materially dependent on rare event regimes")
