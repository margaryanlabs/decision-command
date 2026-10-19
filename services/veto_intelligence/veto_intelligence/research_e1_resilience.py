"""Financial Frontier E1: offline, point-in-time L2 resiliency feature prototype.

NOT a prediction model, execution signal, causal result, or production service.
Requires true timestamped L2 snapshots; OHLCV and isolated books are insufficient.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import isfinite
from statistics import median

VERSION = "financial-frontier-e1-recovery-v0.1"


@dataclass(frozen=True)
class DepthFrame:
    ts_ms: int
    bids: tuple[tuple[float, float], ...]
    asks: tuple[tuple[float, float], ...]


@dataclass(frozen=True)
class ResilienceObservation:
    observed_at_ms: int
    status: str
    spread_bps: float | None
    bid_depth_usd: float | None
    ask_depth_usd: float | None
    bid_depth_ratio: float | None
    ask_depth_ratio: float | None
    bid_recovery_median_ms: float | None
    ask_recovery_median_ms: float | None
    completed_bid_events: int
    completed_ask_events: int
    censored_bid_events: int
    censored_ask_events: int
    definition: str = VERSION


def _measure(frame: DepthFrame, band_bps: float) -> tuple[float, float, float]:
    if not frame.bids or not frame.asks:
        raise ValueError("Missing order-book side")
    for book, descending in ((frame.bids, True), (frame.asks, False)):
        if any(not (isfinite(px) and isfinite(qty) and px > 0 and qty > 0) for px, qty in book):
            raise ValueError("Invalid L2 level")
        if any((book[i][0] <= book[i + 1][0]) if descending else (book[i][0] >= book[i + 1][0]) for i in range(len(book)-1)):
            raise ValueError("Unsorted or duplicated L2 levels")
    bid, ask = frame.bids[0][0], frame.asks[0][0]
    if bid >= ask:
        raise ValueError("Locked or crossed book")
    mid = (bid + ask) / 2
    lo, hi = mid * (1 - band_bps/10000), mid * (1 + band_bps/10000)
    if frame.bids[-1][0] >= lo or frame.asks[-1][0] <= hi:
        raise ValueError("Depth truncated inside requested price band")
    bid_depth = sum(px*qty for px, qty in frame.bids if px >= lo)
    ask_depth = sum(px*qty for px, qty in frame.asks if px <= hi)
    return ((ask - bid)/mid*10000, bid_depth, ask_depth)


def measure_resilience(
    frames: list[DepthFrame], *, as_of_ms: int, band_bps: float = 5,
    baseline_snapshots: int = 8, drop_fraction: float = .5,
    recovery_fraction: float = .8, min_completed_events: int = 3,
    max_gap_ms: int = 10_000,
) -> ResilienceObservation:
    """Only events completed at/before as_of contribute to the recovery feature.

    Fixed-mid-relative depth at each frame is descriptive L2, not proof of
    order replenishment: quotes may migrate with the midprice.
    Ongoing events are right-censored, never assigned future recovery times.
    """
    if not (0 < band_bps < 100 and baseline_snapshots >= 3 and
            0 < drop_fraction < recovery_fraction <= 1 and
            min_completed_events >= 1 and max_gap_ms > 0):
        raise ValueError("Invalid E1 settings")
    selected = [f for f in frames if f.ts_ms <= as_of_ms]
    if len(selected) < baseline_snapshots + 2:
        raise ValueError("Insufficient L2 observations")
    if any(not isinstance(f.ts_ms, int) or f.ts_ms < 0 for f in frames):
        raise ValueError("Invalid timestamp")
    if any(right.ts_ms <= left.ts_ms for left,right in zip(frames, frames[1:])):
        raise ValueError("Frames must be strictly increasing")
    if any(right.ts_ms-left.ts_ms > max_gap_ms for left,right in zip(selected, selected[1:])):
        raise ValueError("Missing L2 interval: sequence reconstruction or gap recovery required")
    series = [_measure(f, band_bps) for f in selected]
    finished: list[list[float]] = [[],[]]
    current: list[tuple[int,float]|None] = [None,None]
    censored = [0,0]
    for i in range(baseline_snapshots, len(selected)):
        for side in (0,1):
            depth = series[i][side+1]
            if current[side] is not None:
                begun, reference = current[side]
                if depth >= recovery_fraction*reference:
                    finished[side].append(float(selected[i].ts_ms-begun))
                    current[side] = None
                continue
            prior = median(item[side+1] for item in series[i-baseline_snapshots:i])
            if prior > 0 and depth < drop_fraction*prior:
                current[side] = (selected[i].ts_ms, prior)
    for side in (0,1):
        if current[side] is not None:
            censored[side] += 1
    last = series[-1]
    previous = series[-(baseline_snapshots+1):-1]
    refs = [median(entry[side+1] for entry in previous) for side in (0,1)]
    ratios = [last[side+1]/refs[side] if refs[side]>0 else None for side in (0,1)]
    ready = all(len(x)>=min_completed_events for x in finished)
    return ResilienceObservation(
        selected[-1].ts_ms, "RESEARCH_FEATURE_READY" if ready else "INSUFFICIENT_REPLENISHMENT_HISTORY",
        last[0],last[1],last[2],ratios[0],ratios[1],
        median(finished[0]) if len(finished[0]) >= min_completed_events else None,
        median(finished[1]) if len(finished[1]) >= min_completed_events else None,
        len(finished[0]),len(finished[1]),censored[0],censored[1],
    )
