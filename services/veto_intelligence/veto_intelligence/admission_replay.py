from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from math import isfinite
from typing import Literal

from .admission import AdmissionContext, AdmissionResult
from .edge_validation import ReplayObservation

Regime = Literal["TREND", "RANGE", "HIGH_VOL", "LOW_VOL", "EVENT", "UNKNOWN"]


@dataclass(slots=True, frozen=True)
class AdmissionSnapshot:
    symbol: str
    event_ts: str | datetime
    model_version: str
    decision: str
    score: float
    confidence: float
    estimated_cost_bps: float
    regime: Regime
    forward_return_bps: float | None = None
    candidate_direction: str | None = None

    def __post_init__(self) -> None:
        # asyncpg returns NUMERIC columns as Decimal; all math downstream uses float.
        for name in ("score", "confidence", "estimated_cost_bps", "forward_return_bps"):
            value = getattr(self, name)
            if value is None and name == "forward_return_bps":
                continue
            number = float(value)
            if not isfinite(number):
                raise ValueError(f"{name} must be finite")
            object.__setattr__(self, name, number)
        if isinstance(self.event_ts, datetime):
            value = self.event_ts
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            object.__setattr__(self, "event_ts", value.astimezone(timezone.utc).isoformat())

    def to_dict(self) -> dict:
        return asdict(self)


def classify_regime(ctx: AdmissionContext) -> Regime:
    event_risk = max(ctx.scheduled_event_risk or 0.0, ctx.geopolitical_event_risk or 0.0)
    if event_risk >= 0.60:
        return "EVENT"
    if ctx.volatility_shock_z >= 1.5 or ctx.liquidity_vacuum_z >= 1.5:
        return "HIGH_VOL"
    if ctx.volatility_shock_z <= -0.8 and abs(ctx.order_flow_imbalance) < 0.20:
        return "LOW_VOL"
    directional_pressure = abs(ctx.order_flow_imbalance) + abs(ctx.depth_imbalance) + abs(ctx.microprice_edge_bps) / 4.0
    if directional_pressure >= 1.15:
        return "TREND"
    if directional_pressure <= 0.45:
        return "RANGE"
    return "UNKNOWN"


def build_admission_snapshot(
    *,
    symbol: str,
    event_ts: str,
    model_version: str,
    ctx: AdmissionContext,
    result: AdmissionResult,
    forward_return_bps: float | None = None,
) -> AdmissionSnapshot:
    estimated_cost_bps = max(0.0, ctx.spread_bps / 2.0) + max(0.0, ctx.expected_slippage_bps)
    return AdmissionSnapshot(
        symbol=symbol,
        event_ts=event_ts,
        model_version=model_version,
        decision=result.decision,
        score=result.score,
        confidence=result.confidence,
        estimated_cost_bps=round(estimated_cost_bps, 4),
        regime=classify_regime(ctx),
        forward_return_bps=forward_return_bps,
    )


def to_replay_observation(snapshot: AdmissionSnapshot) -> ReplayObservation:
    if snapshot.forward_return_bps is None:
        raise ValueError("forward_return_bps is required before replay validation")
    return ReplayObservation(
        decision=snapshot.decision,  # type: ignore[arg-type]
        forward_return_bps=snapshot.forward_return_bps,
        score=snapshot.score,
        confidence=snapshot.confidence,
        estimated_cost_bps=snapshot.estimated_cost_bps,
        regime=snapshot.regime,
        symbol=snapshot.symbol,
        candidate_direction=snapshot.candidate_direction,
    )
