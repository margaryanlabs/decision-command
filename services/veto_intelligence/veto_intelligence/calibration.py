from __future__ import annotations

import math
from dataclasses import dataclass, asdict
from statistics import median
from typing import Iterable


@dataclass(slots=True)
class CalibrationRow:
    action: str
    direction: str
    horizon: str
    n: int
    wins: int
    hit_rate: float | None
    wilson_low: float | None
    wilson_high: float | None
    mean_edge_bps: float | None
    median_edge_bps: float | None
    p10_edge_bps: float | None
    mean_abs_move_bps: float | None
    status: str
    eligible_for_review: bool


def _quantile(values: list[float], q: float) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    pos = (len(ordered) - 1) * q
    lo = int(math.floor(pos))
    hi = int(math.ceil(pos))
    if lo == hi:
        return ordered[lo]
    w = pos - lo
    return ordered[lo] * (1 - w) + ordered[hi] * w


def wilson_interval(wins: int, n: int, z: float = 1.96) -> tuple[float | None, float | None]:
    if n <= 0:
        return None, None
    p = wins / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    margin = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denom
    return max(0.0, centre - margin), min(1.0, centre + margin)


def classify_calibration(*, n: int, direction: str, mean_edge_bps: float | None, wilson_low: float | None, p10_edge_bps: float | None) -> tuple[str, bool]:
    """Conservative shadow promotion gate.

    Directional groups need enough observations, positive average edge, a 95%
    Wilson lower bound above chance, and a downside tail that is not deeply
    negative. Neutral signals are calibration-only and never promotion eligible.
    """
    if n < 30:
        return "INSUFFICIENT", False
    if direction not in {"long", "short"}:
        return "OBSERVED", False
    if n < 100:
        if mean_edge_bps is not None and mean_edge_bps > 0 and (wilson_low or 0) >= 0.50:
            return "EARLY", False
        return "REJECT", False
    if mean_edge_bps is None or mean_edge_bps <= 0:
        return "REJECT", False
    if (wilson_low or 0) < 0.52:
        return "REJECT", False
    if p10_edge_bps is not None and p10_edge_bps < -35:
        return "PROMISING", False
    return "ELIGIBLE", True


def summarize_group(*, action: str, direction: str, horizon: str, edges: Iterable[float | None], abs_moves: Iterable[float], correctness: Iterable[bool | None]) -> CalibrationRow:
    edge_values = [float(x) for x in edges if x is not None]
    abs_values = [float(x) for x in abs_moves]
    bools = [bool(x) for x in correctness if x is not None]
    n = len(abs_values)
    wins = sum(1 for x in bools if x)
    hit_rate = wins / len(bools) if bools else None
    low, high = wilson_interval(wins, len(bools)) if bools else (None, None)
    mean_edge = sum(edge_values) / len(edge_values) if edge_values else None
    median_edge = median(edge_values) if edge_values else None
    p10_edge = _quantile(edge_values, 0.10)
    mean_abs = sum(abs_values) / n if n else None
    status, eligible = classify_calibration(
        n=n,
        direction=direction,
        mean_edge_bps=mean_edge,
        wilson_low=low,
        p10_edge_bps=p10_edge,
    )
    return CalibrationRow(
        action=action,
        direction=direction,
        horizon=horizon,
        n=n,
        wins=wins,
        hit_rate=hit_rate,
        wilson_low=low,
        wilson_high=high,
        mean_edge_bps=mean_edge,
        median_edge_bps=median_edge,
        p10_edge_bps=p10_edge,
        mean_abs_move_bps=mean_abs,
        status=status,
        eligible_for_review=eligible,
    )


def as_payload(row: CalibrationRow) -> dict:
    return asdict(row)
