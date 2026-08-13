from __future__ import annotations

from dataclasses import dataclass, fields
from datetime import datetime, timezone
from typing import Mapping


GOLD_MODEL_VERSION = "gold-factor-v1"


def _bounded(value: float, bound: float = 3.0) -> float:
    return max(-bound, min(bound, value))


@dataclass(slots=True, frozen=True)
class GoldInputs:
    real_yield_impulse_z: float | None
    usd_impulse_z: float | None
    fed_easing_impulse_z: float | None
    inflation_expectations_z: float | None
    etf_flow_impulse_z: float | None
    central_bank_demand_z: float | None
    physical_demand_z: float | None
    cot_positioning_percentile: float | None
    positioning_change_z: float | None
    atm_iv_z: float | None
    put_call_skew_z: float | None
    futures_curve_slope_z: float | None
    realized_volatility_z: float | None
    event_risk: float | None
    spread_bps: float | None
    execution_slippage_bps: float | None
    source_quality: Mapping[str, float]


@dataclass(slots=True, frozen=True)
class GoldFactor:
    name: str
    score: float
    contribution: float
    evidence: tuple[str, ...]


@dataclass(slots=True, frozen=True)
class GoldAssessment:
    state: str
    score: float | None
    confidence: float
    factors: tuple[GoldFactor, ...]
    data_quality_status: str
    observed_at: datetime
    model_version: str = GOLD_MODEL_VERSION


def _value(value: float | None) -> float:
    return 0.0 if value is None else float(value)


def assess_gold(
    inputs: GoldInputs, *, observed_at: datetime | None = None
) -> GoldAssessment:
    available = {
        row.name: getattr(inputs, row.name)
        for row in fields(inputs)
        if row.name != "source_quality" and getattr(inputs, row.name) is not None
    }
    coverage = len(available) / 15.0
    qualities = [max(0.0, min(100.0, value)) for value in inputs.source_quality.values()]
    source_quality = sum(qualities) / len(qualities) if qualities else 0.0
    confidence = min(100.0, 65.0 * coverage + 0.35 * source_quality)
    status = "GOOD" if confidence >= 72 else "DEGRADED" if confidence >= 45 else "INVALID"
    if status == "INVALID":
        return GoldAssessment(
            "DECISION_UNAVAILABLE",
            None,
            round(confidence, 1),
            (),
            status,
            observed_at or datetime.now(timezone.utc),
        )

    macro = _bounded(
        -_value(inputs.real_yield_impulse_z)
        - _value(inputs.usd_impulse_z)
        + _value(inputs.fed_easing_impulse_z)
        + 0.5 * _value(inputs.inflation_expectations_z)
    )
    flows = _bounded(
        _value(inputs.etf_flow_impulse_z)
        + 0.6 * _value(inputs.central_bank_demand_z)
        + 0.4 * _value(inputs.physical_demand_z)
    )
    percentile = inputs.cot_positioning_percentile
    crowding = 0.0 if percentile is None else max(0.0, (percentile - 80.0) / 10.0)
    positioning = _bounded(_value(inputs.positioning_change_z) - crowding)
    options = _bounded(
        -0.35 * max(0.0, _value(inputs.atm_iv_z))
        + 0.35 * _value(inputs.put_call_skew_z)
    )
    curve = _bounded(-_value(inputs.futures_curve_slope_z))
    volatility = _bounded(-abs(_value(inputs.realized_volatility_z)))
    event = _bounded(-3.0 * max(0.0, _value(inputs.event_risk)))
    liquidity = _bounded(
        -max(0.0, (_value(inputs.spread_bps) - 3.0) / 5.0)
        - max(0.0, (_value(inputs.execution_slippage_bps) - 5.0) / 10.0)
    )
    specs = (
        ("Macro", macro, 5.0, ("real yields", "USD", "Fed", "inflation expectations")),
        ("Positioning", positioning, 3.0, ("CFTC positioning", "crowding percentile")),
        ("Flows", flows, 3.5, ("ETF flows", "central-bank demand", "physical demand")),
        ("Options", options, 2.0, ("ATM IV", "skew")),
        ("Volatility", volatility, 2.0, ("realized volatility",)),
        ("Event risk", event, 2.5, ("scheduled and geopolitical events",)),
        ("Liquidity", liquidity, 2.0, ("spread", "estimated slippage")),
        ("Futures curve", curve, 1.5, ("GC curve",)),
    )
    factors = tuple(
        GoldFactor(name, round(raw, 3), round(raw * weight, 2), evidence)
        for name, raw, weight, evidence in specs
    )
    total = max(0.0, min(100.0, 50.0 + sum(row.contribution for row in factors)))
    state = "SUPPORTIVE" if total >= 64 else "ADVERSE" if total <= 36 else "MIXED"
    return GoldAssessment(
        state,
        round(total, 1),
        round(confidence, 1),
        factors,
        status,
        observed_at or datetime.now(timezone.utc),
    )
