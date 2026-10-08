"""SHADOW-only, first-order Market Fracture Energy research estimator.

This is a constrained *local surrogate*, not a calibrated probability of a
regime switch, causal liquidation simulator, or live sizing signal. All inputs
are supplied by a point-in-time research caller. No collector, admission,
execution or transport module imports this code.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from math import isfinite
from typing import Mapping, Sequence

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False


class FractureStatus(StrEnum):
    ESTIMATED_LOCAL_SURROGATE = "ESTIMATED_LOCAL_SURROGATE"
    ALREADY_AT_BOUNDARY = "ALREADY_AT_BOUNDARY"
    UNAVAILABLE_STALE_EVIDENCE = "UNAVAILABLE_STALE_EVIDENCE"
    UNREACHABLE_WITH_OBSERVED_CAPACITY = "UNREACHABLE_WITH_OBSERVED_CAPACITY"


@dataclass(frozen=True)
class PressureChannel:
    """One observed, same-side shock channel, with explicit units.

    sensitivity_margin_per_usd is a *research estimate* of reduction in
    dimensionless regime-separation margin per USD of aggressive flow.
    impact_cost_usd_per_usd_squared yields an impact-cost surrogate in USD for
    a quadratic q^2 term. Neither quantity should be inferred from raw OI.
    """

    name: str
    sensitivity_margin_per_usd: float
    impact_cost_usd_per_usd_squared: float
    max_observed_notional_usd: float
    available_at: datetime
    capacity_source: str = "OBSERVED_L2"


@dataclass(frozen=True)
class MarketFractureEstimate:
    status: FractureStatus
    shock_side: str
    horizon_seconds: int
    sensitivity_model_version: str
    required_margin_reduction: float
    observed_max_margin_reduction: float
    estimated_pressure_usd: float | None
    quadratic_impact_cost_usd: float | None
    pressure_by_channel_usd: Mapping[str, float]
    max_evidence_age_seconds: float
    assumption: str = "LOCAL_LINEAR_DIAGONAL_IMPACT_SHADOW_UNVALIDATED"
    production_decision_authority: bool = False


def estimate_market_fracture(
    *,
    current_regime_separation_margin: float,
    fracture_boundary_margin: float,
    channels: Sequence[PressureChannel],
    shock_side: str,
    state_available_at: datetime,
    as_of: datetime,
    max_age_seconds: float,
    horizon_seconds: int,
    sensitivity_model_version: str,
) -> MarketFractureEstimate:
    """Minimize sum(cost_i * q_i^2), subject to sum(sensitivity_i*q_i)>=gap,
    and 0<=q_i<=observed_capacity_i.

    The diagonal quadratic objective permits a unique capped water-filling
    solution q_i=min(cap_i, mu*sensitivity_i/cost_i), with mu found by
    bisection. The result is a CONDITIONAL first-order scenario, not a
    validated market-break threshold or a probability. No estimates are
    returned for stale/unavailable observed capacity.
    """
    if shock_side not in ("BUY", "SELL"):
        raise ValueError("shock_side must be BUY or SELL")
    if not sensitivity_model_version.strip():
        raise ValueError("sensitivity_model_version is required")
    if horizon_seconds <= 0:
        raise ValueError("horizon_seconds must be positive")
    _finite(current_regime_separation_margin, "current margin")
    _finite(fracture_boundary_margin, "boundary margin")
    if not isfinite(max_age_seconds) or max_age_seconds <= 0:
        raise ValueError("max_age_seconds must be finite and positive")
    if not channels:
        raise ValueError("at least one channel is required")
    _utc_aware(as_of, "as_of")
    timestamps = [state_available_at]
    names: set[str] = set()
    for c in channels:
        if not c.name or c.name in names:
            raise ValueError("channel names must be nonempty and unique")
        names.add(c.name)
        _nonnegative(c.sensitivity_margin_per_usd, "sensitivity")
        _positive(c.impact_cost_usd_per_usd_squared, "quadratic impact cost")
        _nonnegative(c.max_observed_notional_usd, "observed capacity")
        if c.capacity_source != "OBSERVED_L2":
            raise ValueError("capacity_source must be OBSERVED_L2, never volume/OI proxy")
        if not isfinite(c.sensitivity_margin_per_usd * c.max_observed_notional_usd):
            raise ValueError("unrepresentable state response at observed capacity")
        timestamps.append(c.available_at)
    ages = []
    for stamp in timestamps:
        _utc_aware(stamp, "available_at")
        age = (as_of - stamp).total_seconds()
        if age < 0:
            raise ValueError("future-available evidence is forbidden")
        ages.append(age)
    oldest = max(ages)
    gap = max(0.0, current_regime_separation_margin - fracture_boundary_margin)
    reachable = sum(
        c.sensitivity_margin_per_usd * c.max_observed_notional_usd for c in channels
    )
    common = dict(
        shock_side=shock_side,
        horizon_seconds=horizon_seconds,
        sensitivity_model_version=sensitivity_model_version,
        required_margin_reduction=gap,
        observed_max_margin_reduction=reachable,
        max_evidence_age_seconds=oldest,
    )
    if oldest > max_age_seconds:
        return MarketFractureEstimate(
            status=FractureStatus.UNAVAILABLE_STALE_EVIDENCE,
            estimated_pressure_usd=None,
            quadratic_impact_cost_usd=None,
            pressure_by_channel_usd={},
            **common,
        )
    if gap == 0:
        return MarketFractureEstimate(
            status=FractureStatus.ALREADY_AT_BOUNDARY,
            estimated_pressure_usd=0.0,
            quadratic_impact_cost_usd=0.0,
            pressure_by_channel_usd={c.name: 0.0 for c in channels},
            **common,
        )
    if reachable < gap and not _close(reachable, gap):
        return MarketFractureEstimate(
            status=FractureStatus.UNREACHABLE_WITH_OBSERVED_CAPACITY,
            estimated_pressure_usd=None,
            quadratic_impact_cost_usd=None,
            pressure_by_channel_usd={},
            **common,
        )

    # All q are constrained to the one requested side: no hidden offsetting
    # buy orders or unobserved cross-venue liquidity is introduced.
    ceiling = max(
        (
            c.max_observed_notional_usd
            * c.impact_cost_usd_per_usd_squared
            / c.sensitivity_margin_per_usd
            for c in channels
            if c.sensitivity_margin_per_usd > 0
        ),
        default=0.0,
    )
    if not isfinite(ceiling):
        raise ValueError("unrepresentable optimization scale")
    low, high = 0.0, ceiling
    for _ in range(120):
        mu = (low + high) / 2.0
        reduction = sum(
            c.sensitivity_margin_per_usd
            * min(
                c.max_observed_notional_usd,
                mu * c.sensitivity_margin_per_usd / c.impact_cost_usd_per_usd_squared,
            )
            for c in channels
        )
        if reduction < gap:
            low = mu
        else:
            high = mu
    pressure = {
        c.name: (
            min(
                c.max_observed_notional_usd,
                high * c.sensitivity_margin_per_usd / c.impact_cost_usd_per_usd_squared,
            )
            if c.sensitivity_margin_per_usd > 0 else 0.0
        )
        for c in channels
    }
    return MarketFractureEstimate(
        status=FractureStatus.ESTIMATED_LOCAL_SURROGATE,
        estimated_pressure_usd=sum(pressure.values()),
        quadratic_impact_cost_usd=sum(
            c.impact_cost_usd_per_usd_squared * pressure[c.name] ** 2
            for c in channels
        ),
        pressure_by_channel_usd=pressure,
        **common,
    )


def _finite(value: float, label: str) -> None:
    if not isfinite(value):
        raise ValueError(f"{label} must be finite")


def _nonnegative(value: float, label: str) -> None:
    _finite(value, label)
    if value < 0:
        raise ValueError(f"{label} must be nonnegative")


def _positive(value: float, label: str) -> None:
    _finite(value, label)
    if value <= 0:
        raise ValueError(f"{label} must be positive")


def _utc_aware(value: datetime, label: str) -> None:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError(f"{label} must have timezone information")


def _close(a: float, b: float) -> bool:
    return abs(a - b) <= 1e-12 * max(abs(a), abs(b), 1e-12)
