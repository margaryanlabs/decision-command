from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Sequence

from .event_execution_calibration import (
    EventExecutionCalibration,
    EventExecutionCalibrationObservation,
    calibrate_event_execution,
)
from .event_regime_classifier import EventType


@dataclass(frozen=True)
class VenueEventCalibrationKey:
    event_type: EventType
    venue: str
    symbol: str
    liquidity_bucket: str


@dataclass(frozen=True)
class VenueEventCalibration:
    key: VenueEventCalibrationKey
    calibration: EventExecutionCalibration


def calibrate_venue_event_execution(
    key: VenueEventCalibrationKey,
    observations: Sequence[EventExecutionCalibrationObservation],
    *,
    min_tighten_n: int = 15,
    min_ease_n: int = 150,
) -> VenueEventCalibration:
    """Calibrate shock execution for an exact event/venue/symbol/liquidity slice.

    Tightening may occur with a smaller exact-slice sample because underestimating
    venue-specific shock risk is dangerous. Easing requires more evidence than the
    global event calibrator and still remains an EASE_CANDIDATE until independent
    holdout approval is supplied by the caller.
    """
    calibration = calibrate_event_execution(
        key.event_type,
        observations,
        min_tighten_n=min_tighten_n,
        min_ease_n=min_ease_n,
    )
    return VenueEventCalibration(key=key, calibration=calibration)


def conservative_merge_event_calibration(
    global_calibration: EventExecutionCalibration | None,
    venue_calibration: VenueEventCalibration | None,
) -> EventExecutionCalibration | None:
    """Merge global and exact-slice calibration without reducing conservatism.

    The exact venue slice can only make the applied calibration harsher unless an
    upstream holdout approval explicitly authorizes easing. This function therefore
    returns the max cost/gap penalty and min fill adjustment across available inputs.
    """
    candidates = [c for c in (global_calibration, venue_calibration.calibration if venue_calibration else None) if c is not None]
    if not candidates:
        return None
    event_type = candidates[0].event_type
    sample_n = sum(c.sample_n for c in candidates)
    decision = "TIGHTEN" if any(c.decision == "TIGHTEN" for c in candidates) else ("HOLD" if any(c.decision == "HOLD" for c in candidates) else candidates[0].decision)
    return EventExecutionCalibration(
        event_type=event_type,
        decision=decision,  # type: ignore[arg-type]
        sample_n=sample_n,
        cost_multiplier_adjustment=max(c.cost_multiplier_adjustment for c in candidates),
        fill_haircut_adjustment=min(c.fill_haircut_adjustment for c in candidates),
        gap_buffer_bps=max(c.gap_buffer_bps for c in candidates),
        cost_underprediction_rate=max(c.cost_underprediction_rate for c in candidates),
        fill_overprediction_rate=max(c.fill_overprediction_rate for c in candidates),
        reason="conservative merge of global event and exact venue-event calibration",
    )
