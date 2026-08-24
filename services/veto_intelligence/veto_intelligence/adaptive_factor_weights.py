from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Mapping

from .decision_factor_attribution import FactorAttribution, FactorHealth
from .factor_drift import FactorDriftAssessment, FactorDriftState


class WeightProposalState(StrEnum):
    ACCEPT = "ACCEPT"
    HOLD = "HOLD"
    REJECT = "REJECT"


@dataclass(frozen=True)
class FactorWeightPolicy:
    min_weight: Decimal = Decimal("0.02")
    max_weight: Decimal = Decimal("0.35")
    max_step: Decimal = Decimal("0.05")
    quarantine_weight: Decimal = Decimal("0")
    watch_multiplier: Decimal = Decimal("0.75")
    edge_multiplier: Decimal = Decimal("1.15")


@dataclass(frozen=True)
class FactorWeightChange:
    factor: str
    current_weight: Decimal
    proposed_weight: Decimal
    delta: Decimal
    reason_codes: tuple[str, ...]


@dataclass(frozen=True)
class FactorWeightProposal:
    state: WeightProposalState
    changes: tuple[FactorWeightChange, ...]
    normalized_weights: tuple[tuple[str, Decimal], ...]
    reason_codes: tuple[str, ...]


def _clip(value: Decimal, lower: Decimal, upper: Decimal) -> Decimal:
    return min(upper, max(lower, value))


def _normalize(weights: Mapping[str, Decimal]) -> dict[str, Decimal]:
    total = sum(weights.values(), Decimal("0"))
    if total <= 0:
        raise ValueError("at least one positive factor weight is required")
    return {key: value / total for key, value in weights.items()}


def propose_factor_weights(
    *,
    current_weights: Mapping[str, Decimal],
    recent_attribution: Mapping[str, FactorAttribution],
    drift: Mapping[str, FactorDriftAssessment],
    policy: FactorWeightPolicy = FactorWeightPolicy(),
) -> FactorWeightProposal:
    if not current_weights:
        raise ValueError("current_weights must not be empty")
    if policy.min_weight < 0 or policy.max_weight <= policy.min_weight:
        raise ValueError("invalid weight bounds")
    if policy.max_step <= 0:
        raise ValueError("max_step must be positive")

    raw: dict[str, Decimal] = {}
    changes: list[FactorWeightChange] = []
    global_reasons: list[str] = []

    for factor, current in current_weights.items():
        if current < 0:
            raise ValueError("factor weights must be non-negative")
        attribution = recent_attribution.get(factor)
        drift_state = drift.get(factor)
        reasons: list[str] = []
        target = current

        if attribution is None or drift_state is None:
            reasons.append("MISSING_RECENT_EVIDENCE")
            global_reasons.append(f"{factor}:MISSING_RECENT_EVIDENCE")
        elif drift_state.state is FactorDriftState.QUARANTINE:
            target = policy.quarantine_weight
            reasons.append("FACTOR_QUARANTINED")
        elif drift_state.state is FactorDriftState.INSUFFICIENT:
            reasons.append("INSUFFICIENT_FACTOR_EVIDENCE")
            global_reasons.append(f"{factor}:INSUFFICIENT_FACTOR_EVIDENCE")
        else:
            if drift_state.state is FactorDriftState.WATCH:
                target *= policy.watch_multiplier
                reasons.append("FACTOR_WATCH_REDUCE")
            if attribution.health is FactorHealth.EDGE_CREATING and drift_state.state is FactorDriftState.STABLE:
                target *= policy.edge_multiplier
                reasons.append("STABLE_EDGE_CREATING_FACTOR")
            elif attribution.health is FactorHealth.EDGE_DESTROYING:
                target = policy.quarantine_weight
                reasons.append("EDGE_DESTROYING_FACTOR")

        if target > 0:
            target = _clip(target, policy.min_weight, policy.max_weight)
        delta = target - current
        if abs(delta) > policy.max_step:
            target = current + (policy.max_step if delta > 0 else -policy.max_step)
            reasons.append("MAX_STEP_CLIPPED")

        raw[factor] = max(Decimal("0"), target)
        changes.append(FactorWeightChange(factor, current, raw[factor], raw[factor] - current, tuple(reasons)))

    try:
        normalized = _normalize(raw)
    except ValueError:
        return FactorWeightProposal(
            WeightProposalState.REJECT,
            tuple(changes),
            (),
            ("ALL_FACTORS_DISABLED",),
        )

    normalized_changes = tuple(
        FactorWeightChange(
            row.factor,
            row.current_weight,
            normalized[row.factor],
            normalized[row.factor] - row.current_weight,
            row.reason_codes,
        )
        for row in changes
    )

    if global_reasons:
        state = WeightProposalState.HOLD
    else:
        state = WeightProposalState.ACCEPT

    return FactorWeightProposal(
        state,
        normalized_changes,
        tuple(sorted(normalized.items())),
        tuple(dict.fromkeys(global_reasons)),
    )
