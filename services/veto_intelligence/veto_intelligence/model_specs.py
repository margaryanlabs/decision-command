from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class TacticalSpec:
    version: str
    safety_weight: float
    flow_weight: float
    continuation_weight: float
    bias_ofi: float
    bias_micro: float
    bias_depth: float
    bias_liquidation: float
    regime_adjustments: dict[str, dict[str, float]]


CHAMPION = TacticalSpec(
    version="tactical-v0.1",
    safety_weight=.55,
    flow_weight=.25,
    continuation_weight=.20,
    bias_ofi=.50,
    bias_micro=.20,
    bias_depth=.20,
    bias_liquidation=.10,
    regime_adjustments={},
)

FLOW_CHALLENGER = TacticalSpec(
    version="tactical-v0.2-challenger",
    safety_weight=.50,
    flow_weight=.30,
    continuation_weight=.20,
    bias_ofi=.55,
    bias_micro=.20,
    bias_depth=.15,
    bias_liquidation=.10,
    regime_adjustments={
        "FLOW_TREND": {"flow_multiplier": 1.10, "quality_bonus": 3.0},
        "CROWDED": {"flow_multiplier": .90, "quality_bonus": -4.0},
        "LIQUIDITY_STRESS": {"flow_multiplier": .85, "quality_bonus": -8.0},
        "VOLATILITY_SHOCK": {"flow_multiplier": .80, "quality_bonus": -10.0},
    },
)

LIQUIDITY_CHALLENGER = TacticalSpec(
    version="tactical-v0.3-liquidity",
    safety_weight=.60,
    flow_weight=.18,
    continuation_weight=.22,
    bias_ofi=.42,
    bias_micro=.18,
    bias_depth=.28,
    bias_liquidation=.12,
    regime_adjustments={
        "FLOW_TREND": {"flow_multiplier": 1.02, "quality_bonus": 1.0},
        "CROWDED": {"flow_multiplier": .86, "quality_bonus": -5.0},
        "LIQUIDITY_STRESS": {"flow_multiplier": .70, "quality_bonus": -14.0},
        "VOLATILITY_SHOCK": {"flow_multiplier": .72, "quality_bonus": -12.0},
    },
)

# Backwards-compatible alias used by the V5 pair comparison.
CHALLENGER = FLOW_CHALLENGER
CHALLENGERS = (FLOW_CHALLENGER, LIQUIDITY_CHALLENGER)
MODEL_SPECS = {spec.version: spec for spec in (CHAMPION, *CHALLENGERS)}
