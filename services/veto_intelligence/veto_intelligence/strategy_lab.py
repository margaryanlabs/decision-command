from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum


STRATEGY_LAB_VERSION = "strategy-lab-v2-prospective-qualification"


class StrategyFamily(StrEnum):
    TREND = "TREND"
    BREAKOUT = "BREAKOUT"
    MEAN_REVERSION = "MEAN_REVERSION"
    LIQUIDATION_FLOW = "LIQUIDATION_FLOW"
    FUNDING_BASIS = "FUNDING_BASIS"
    VOLATILITY_EXPANSION = "VOLATILITY_EXPANSION"
    EVENT_DRIVEN = "EVENT_DRIVEN"


@dataclass(frozen=True, slots=True)
class StrategySpec:
    strategy_id: str
    family: StrategyFamily
    allowed_regimes: tuple[str, ...]
    blocked_regimes: tuple[str, ...]
    minimum_regime_confidence: float
    minimum_data_quality: float
    minimum_source_independence: float
    maximum_event_risk: float
    maximum_red_team_disagreement: float
    paper_only: bool = True
    version: str = STRATEGY_LAB_VERSION


@dataclass(frozen=True, slots=True)
class StrategyCandidate:
    strategy_id: str
    family: StrategyFamily
    state: str
    score: float
    reasons: tuple[str, ...]
    paper_only: bool
    version: str = STRATEGY_LAB_VERSION


DEFAULT_STRATEGIES: tuple[StrategySpec, ...] = (
    StrategySpec("trend-follow-v1", StrategyFamily.TREND, ("TREND",), ("CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.62, 74.0, 0.62, 0.58, 0.58),
    StrategySpec("breakout-v1", StrategyFamily.BREAKOUT, ("TREND", "VOLATILITY_EXPANSION"), ("CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.65, 76.0, 0.65, 0.52, 0.52),
    StrategySpec("mean-reversion-v1", StrategyFamily.MEAN_REVERSION, ("RANGE",), ("TREND", "CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.64, 76.0, 0.64, 0.50, 0.50),
    StrategySpec("liquidation-flow-v1", StrategyFamily.LIQUIDATION_FLOW, ("TREND", "RANGE", "VOLATILITY_EXPANSION"), ("CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.68, 80.0, 0.68, 0.45, 0.48),
    StrategySpec("funding-basis-v1", StrategyFamily.FUNDING_BASIS, ("TREND", "RANGE"), ("CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.60, 78.0, 0.66, 0.50, 0.55),
    StrategySpec("vol-expansion-v1", StrategyFamily.VOLATILITY_EXPANSION, ("VOLATILITY_EXPANSION", "TREND"), ("CRISIS", "EVENT", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.70, 82.0, 0.70, 0.42, 0.45),
    # Event-driven remains research/shadow in EVENT because Meta-Controller makes
    # EVENT a risk-only regime. The high event-risk cap here lets us collect a
    # truthful shadow track record instead of making the strategy self-block.
    StrategySpec("event-driven-v1", StrategyFamily.EVENT_DRIVEN, ("EVENT",), ("CRISIS", "LIQUIDITY_STRESS", "UNKNOWN", "TRANSITION"), 0.75, 86.0, 0.78, 0.95, 0.35),
)


def normalize_strategy_regime(raw: str | None) -> str:
    """Map engine regime labels onto the stable Strategy Lab vocabulary."""
    normalized = (raw or "UNKNOWN").upper()
    mapping = {
        "TREND": "TREND",
        "FLOW_TREND": "TREND",
        "RANGE": "RANGE",
        "RANGE_CHOP": "RANGE",
        "HIGH_VOLATILITY": "VOLATILITY_EXPANSION",
        "VOLATILITY_SHOCK": "VOLATILITY_EXPANSION",
        "EVENT_RISK": "EVENT",
        "EVENT": "EVENT",
        "STRESS": "CRISIS",
        "CRISIS": "CRISIS",
        "LIQUIDITY_CONTRACTION": "LIQUIDITY_STRESS",
        "LIQUIDITY_STRESS": "LIQUIDITY_STRESS",
    }
    return mapping.get(normalized, "TRANSITION")


def evaluate_strategy(
    spec: StrategySpec,
    *,
    regime: str,
    regime_confidence: float,
    data_quality: float,
    source_independence: float,
    event_risk: float,
    red_team_disagreement: float,
    sample_status: str = "INSUFFICIENT",
) -> StrategyCandidate:
    regime = regime.upper()
    reasons: list[str] = []
    if regime in spec.blocked_regimes:
        reasons.append(f"regime {regime} is explicitly blocked")
    elif regime not in spec.allowed_regimes:
        reasons.append(f"strategy is not scoped to regime {regime}")
    if regime_confidence < spec.minimum_regime_confidence:
        reasons.append("regime confidence is below strategy threshold")
    if data_quality < spec.minimum_data_quality:
        reasons.append("data quality is below strategy threshold")
    if source_independence < spec.minimum_source_independence:
        reasons.append("independent evidence is below strategy threshold")
    if event_risk > spec.maximum_event_risk:
        reasons.append("event risk is above strategy threshold")
    if red_team_disagreement > spec.maximum_red_team_disagreement:
        reasons.append("red-team disagreement is too high")

    status = sample_status.upper()
    if status == "INSUFFICIENT":
        reasons.append("strategy does not yet have sufficient prospective shadow evidence")
    elif status == "OBSERVED":
        reasons.append("prospective track record is observed but not yet qualified for paper authority")
    elif status == "DECAYED":
        reasons.append("prospective strategy edge is decayed")
    elif status != "QUALIFIED":
        reasons.append("strategy evidence state is unrecognized and fails closed")

    regime_margin = max(0.0, regime_confidence - spec.minimum_regime_confidence)
    quality_margin = max(0.0, (data_quality - spec.minimum_data_quality) / 100.0)
    independence_margin = max(0.0, source_independence - spec.minimum_source_independence)
    risk_margin = max(0.0, spec.maximum_event_risk - event_risk)
    disagreement_margin = max(0.0, spec.maximum_red_team_disagreement - red_team_disagreement)
    evidence_bonus = 0.08 if status == "QUALIFIED" else 0.03 if status == "OBSERVED" else 0.0
    score = 100.0 * min(1.0, 0.32 + regime_margin + quality_margin + independence_margin + 0.5 * risk_margin + 0.5 * disagreement_margin + evidence_bonus)

    if reasons:
        hard_scope = any("explicitly blocked" in reason or "not scoped" in reason for reason in reasons)
        state = "BLOCKED" if hard_scope else "SHADOW_ONLY"
    else:
        state = "ELIGIBLE"
    return StrategyCandidate(spec.strategy_id, spec.family, state, round(score, 2), tuple(reasons), spec.paper_only)


def rank_strategies(
    *,
    regime: str,
    regime_confidence: float,
    data_quality: float,
    source_independence: float,
    event_risk: float,
    red_team_disagreement: float,
    sample_status_by_strategy: dict[str, str] | None = None,
    registry: tuple[StrategySpec, ...] = DEFAULT_STRATEGIES,
) -> tuple[StrategyCandidate, ...]:
    samples = sample_status_by_strategy or {}
    rows = tuple(
        evaluate_strategy(
            spec,
            regime=regime,
            regime_confidence=regime_confidence,
            data_quality=data_quality,
            source_independence=source_independence,
            event_risk=event_risk,
            red_team_disagreement=red_team_disagreement,
            sample_status=samples.get(spec.strategy_id, "INSUFFICIENT"),
        )
        for spec in registry
    )
    return tuple(sorted(rows, key=lambda row: (row.state != "ELIGIBLE", -row.score, row.strategy_id)))
