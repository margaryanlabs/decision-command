from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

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


@dataclass(frozen=True)
class EventRegimeInputs:
    scheduled_macro_event: str | None = None
    minutes_from_scheduled_event: int | None = None
    liquidation_pressure: Decimal = Decimal("0")
    spread_z: Decimal = Decimal("0")
    depth_z: Decimal = Decimal("0")
    funding_z: Decimal = Decimal("0")
    venue_health_critical: bool = False
    realized_vol_z: Decimal = Decimal("0")


@dataclass(frozen=True)
class EventRegimeLabel:
    event_type: EventType
    confidence: Decimal
    reason: str


def classify_event_regime(
    inputs: EventRegimeInputs,
    *,
    macro_window_minutes: int = 30,
) -> EventRegimeLabel:
    if inputs.venue_health_critical:
        return EventRegimeLabel("VENUE_OUTAGE", Decimal("0.98"), "venue health is critical")

    if inputs.liquidation_pressure >= Decimal("0.80") and inputs.realized_vol_z >= Decimal("2.5"):
        return EventRegimeLabel("LIQUIDATION_CASCADE", Decimal("0.95"), "liquidation pressure and realized volatility indicate a cascade")

    if abs(inputs.funding_z) >= Decimal("4"):
        return EventRegimeLabel("FUNDING_SHOCK", Decimal("0.92"), "funding dislocation exceeds shock threshold")

    macro = (inputs.scheduled_macro_event or "").upper()
    if macro in {"CPI", "FOMC", "NFP"} and inputs.minutes_from_scheduled_event is not None:
        if abs(inputs.minutes_from_scheduled_event) <= macro_window_minutes:
            return EventRegimeLabel(macro, Decimal("0.97"), f"inside scheduled {macro} event window")  # type: ignore[arg-type]

    microstructure_shocks = sum(
        1
        for condition in (
            abs(inputs.spread_z) >= Decimal("4"),
            inputs.depth_z <= Decimal("-4"),
            abs(inputs.realized_vol_z) >= Decimal("4"),
        )
        if condition
    )
    if microstructure_shocks >= 2:
        return EventRegimeLabel("OTHER_SHOCK", Decimal("0.80"), "multiple market microstructure variables are outside normal bounds")

    return EventRegimeLabel("NORMAL", Decimal("0.90"), "no scheduled or observed shock condition is active")
