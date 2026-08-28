from __future__ import annotations

from dataclasses import dataclass
from math import tanh
from typing import Mapping

from .strategy_lab import StrategyFamily, StrategySpec


STRATEGY_SHADOW_VERSION = "strategy-shadow-v1"


@dataclass(frozen=True, slots=True)
class StrategyShadowSignal:
    strategy_id: str
    family: StrategyFamily
    signal: str
    score: float
    confidence: float
    reasons: tuple[str, ...]
    evidence: dict[str, float | str | None]
    version: str = STRATEGY_SHADOW_VERSION


def _number(features: Mapping[str, object], key: str) -> float | None:
    value = features.get(key)
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _soft(value: float | None, scale: float) -> float:
    if value is None:
        return 0.0
    return tanh(value / max(scale, 1e-9))


def _direction(value: float, threshold: float) -> str:
    if value >= threshold:
        return "LONG"
    if value <= -threshold:
        return "SHORT"
    return "WAIT"


def _result(
    spec: StrategySpec,
    *,
    signal: str,
    raw_strength: float,
    evidence: dict[str, float | str | None],
    reasons: list[str] | tuple[str, ...] = (),
) -> StrategyShadowSignal:
    strength = min(1.0, max(0.0, abs(raw_strength)))
    score = round(100.0 * strength, 2)
    confidence = round(min(0.95, 0.35 + 0.60 * strength), 4) if signal != "WAIT" else round(min(0.70, 0.20 + 0.40 * strength), 4)
    return StrategyShadowSignal(spec.strategy_id, spec.family, signal, score, confidence, tuple(reasons), evidence)


def generate_strategy_shadow_signal(
    spec: StrategySpec,
    *,
    regime: str,
    features: Mapping[str, object],
    data_quality: float,
    event_risk: float | None = None,
) -> StrategyShadowSignal:
    """Generate a deterministic research-only strategy stance from observed features.

    This function has no capital, routing, execution or live authority. It is
    intentionally small and replayable so the prospective track record can be
    audited against the exact feature snapshot that created each shadow signal.
    """
    normalized_regime = regime.upper()
    evidence: dict[str, float | str | None] = {
        "regime": normalized_regime,
        "data_quality": round(float(data_quality), 4),
        "return_bps": _number(features, "return_bps"),
        "order_flow_imbalance": _number(features, "order_flow_imbalance"),
        "microprice_edge_bps": _number(features, "microprice_edge_bps"),
        "liquidation_pressure_z": _number(features, "liquidation_pressure_z"),
        "funding_z": _number(features, "funding_z"),
        "oi_shock_z": _number(features, "oi_shock_z"),
        "volatility_shock_z": _number(features, "volatility_shock_z"),
        "liquidity_vacuum_z": _number(features, "liquidity_vacuum_z"),
        "venue_dislocation_bps": _number(features, "venue_dislocation_bps"),
        "basis_z": _number(features, "basis_z"),
        "event_risk": event_risk,
    }
    reasons: list[str] = []
    if normalized_regime not in spec.allowed_regimes:
        return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=(f"regime {normalized_regime} outside shadow scope",))
    if data_quality < max(55.0, spec.minimum_data_quality - 15.0):
        return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("data quality too low even for prospective shadow evidence",))

    ret = _number(features, "return_bps")
    flow = _number(features, "order_flow_imbalance")
    micro = _number(features, "microprice_edge_bps")
    liq = _number(features, "liquidation_pressure_z")
    funding = _number(features, "funding_z")
    oi = _number(features, "oi_shock_z")
    vol = _number(features, "volatility_shock_z")
    vacuum = _number(features, "liquidity_vacuum_z")
    basis = _number(features, "basis_z")

    if spec.family is StrategyFamily.TREND:
        required = (ret, flow, micro)
        if any(value is None for value in required):
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("trend inputs incomplete",))
        composite = 0.45 * _soft(ret, 18.0) + 0.30 * _soft(flow, 0.35) + 0.25 * _soft(micro, 4.0)
        return _result(spec, signal=_direction(composite, 0.28), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.BREAKOUT:
        if ret is None or flow is None or vol is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("breakout inputs incomplete",))
        directional = 0.60 * _soft(ret, 12.0) + 0.40 * _soft(flow, 0.30)
        activation = min(1.0, max(0.0, abs(vol) / 2.0))
        composite = directional * activation
        if abs(vol) < 0.75 or abs(ret) < 6.0:
            reasons.append("breakout activation threshold not reached")
            return _result(spec, signal="WAIT", raw_strength=composite, evidence=evidence, reasons=reasons)
        return _result(spec, signal=_direction(composite, 0.30), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.MEAN_REVERSION:
        if ret is None or micro is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("mean-reversion inputs incomplete",))
        if vacuum is not None and abs(vacuum) >= 2.5:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("liquidity vacuum blocks mean-reversion shadow entry",))
        dislocation = 0.65 * _soft(ret, 14.0) + 0.35 * _soft(micro, 4.0)
        composite = -dislocation
        return _result(spec, signal=_direction(composite, 0.34), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.LIQUIDATION_FLOW:
        if liq is None or flow is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("liquidation-flow inputs incomplete",))
        directional = 0.65 * _soft(flow, 0.30) + 0.35 * _soft(ret, 15.0)
        activation = min(1.0, abs(liq) / 2.5)
        composite = directional * activation
        if abs(liq) < 0.80:
            return _result(spec, signal="WAIT", raw_strength=composite, evidence=evidence, reasons=("liquidation pressure below activation threshold",))
        return _result(spec, signal=_direction(composite, 0.28), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.FUNDING_BASIS:
        if funding is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("funding input unavailable",))
        combined = funding if basis is None else 0.70 * funding + 0.30 * basis
        if abs(combined) < 1.20:
            return _result(spec, signal="WAIT", raw_strength=-_soft(combined, 2.0), evidence=evidence, reasons=("funding/basis dislocation below activation threshold",))
        # Crowded positive carry is tested contrarian; negative carry vice versa.
        composite = -_soft(combined, 2.0)
        if oi is not None:
            composite *= 0.75 + 0.25 * min(1.0, abs(oi) / 2.0)
        return _result(spec, signal=_direction(composite, 0.28), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.VOLATILITY_EXPANSION:
        if vol is None or ret is None or flow is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("volatility-expansion inputs incomplete",))
        directional = 0.55 * _soft(ret, 12.0) + 0.45 * _soft(flow, 0.30)
        activation = min(1.0, abs(vol) / 2.0)
        composite = directional * activation
        if abs(vol) < 1.0:
            return _result(spec, signal="WAIT", raw_strength=composite, evidence=evidence, reasons=("volatility expansion below activation threshold",))
        return _result(spec, signal=_direction(composite, 0.30), raw_strength=composite, evidence=evidence)

    if spec.family is StrategyFamily.EVENT_DRIVEN:
        if event_risk is None:
            return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("verified event risk unavailable",))
        if event_risk < 0.55:
            return _result(spec, signal="WAIT", raw_strength=event_risk, evidence=evidence, reasons=("event materiality below research threshold",))
        if flow is None or ret is None:
            return _result(spec, signal="WAIT", raw_strength=event_risk, evidence=evidence, reasons=("event direction inputs incomplete",))
        directional = 0.55 * _soft(flow, 0.30) + 0.45 * _soft(ret, 15.0)
        composite = directional * min(1.0, event_risk)
        return _result(spec, signal=_direction(composite, 0.32), raw_strength=composite, evidence=evidence)

    return _result(spec, signal="WAIT", raw_strength=0.0, evidence=evidence, reasons=("strategy family has no shadow implementation",))
