from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import Mapping

FACTOR_INFLUENCE_LAB_VERSION = "factor-influence-lab-v1"
DEFAULT_FACTORS = (
    "microstructure",
    "crowding",
    "macro",
    "positioning",
    "liquidity_penalty",
    "event_penalty",
    "portfolio_penalty",
)


class InfluenceProposalState(StrEnum):
    SHADOW_ELIGIBLE = "SHADOW_ELIGIBLE"
    HOLD = "HOLD"
    REJECT = "REJECT"


@dataclass(frozen=True, slots=True)
class FactorEvidence:
    factor: str
    health: str
    drift_state: str
    sample_n: int
    mean_realized_net_edge_bps: float | None = None
    directional_accuracy: float | None = None


@dataclass(frozen=True, slots=True)
class FactorInfluenceChange:
    factor: str
    current_multiplier: float
    proposed_multiplier: float
    delta: float
    reason_codes: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class FactorInfluenceProposal:
    state: InfluenceProposalState
    changes: tuple[FactorInfluenceChange, ...]
    reason_codes: tuple[str, ...]
    requires_shadow_validation: bool = True
    requires_operator_approval: bool = True
    grants_weight_mutation_authority: bool = False
    grants_execution_authority: bool = False
    version: str = FACTOR_INFLUENCE_LAB_VERSION


def _bounded(value: float, lower: float, upper: float) -> float:
    return min(upper, max(lower, value))


def propose_factor_influence(
    *,
    evidence: Mapping[str, FactorEvidence],
    current_multipliers: Mapping[str, float] | None = None,
    factors: tuple[str, ...] = DEFAULT_FACTORS,
    min_multiplier: float = 0.50,
    max_multiplier: float = 1.25,
    max_step: float = 0.10,
    stable_edge_step: float = 0.05,
    watch_step: float = 0.05,
    destructive_step: float = 0.10,
) -> FactorInfluenceProposal:
    """Propose research-only influence multipliers for a shadow challenger.

    The proposal does not alter Admission weights. A multiplier is an overlay for
    research/shadow evaluation only and must be validated out-of-sample before an
    operator may even consider a separately governed model change.
    """
    if not factors or len(set(factors)) != len(factors):
        raise ValueError("factors must be a non-empty unique tuple")
    if min_multiplier <= 0 or max_multiplier <= min_multiplier:
        raise ValueError("invalid multiplier bounds")
    if max_step <= 0 or stable_edge_step < 0 or watch_step < 0 or destructive_step < 0:
        raise ValueError("invalid proposal steps")
    if max(stable_edge_step, watch_step, destructive_step) > max_step:
        raise ValueError("proposal step exceeds max_step")

    current = {factor: 1.0 for factor in factors}
    if current_multipliers is not None:
        unknown = set(current_multipliers) - set(factors)
        if unknown:
            raise ValueError(f"unknown factor multipliers: {sorted(unknown)}")
        for factor, raw in current_multipliers.items():
            value = float(raw)
            if not (min_multiplier <= value <= max_multiplier):
                raise ValueError(f"current multiplier outside bounds: {factor}")
            current[factor] = value

    changes: list[FactorInfluenceChange] = []
    global_reasons: list[str] = []
    hard_reject = False

    for factor in factors:
        row = evidence.get(factor)
        base = current[factor]
        target = base
        reasons: list[str] = []

        if row is None:
            reasons.append("MISSING_FACTOR_EVIDENCE")
            global_reasons.append(f"{factor}:MISSING_FACTOR_EVIDENCE")
        else:
            if row.factor != factor:
                raise ValueError("evidence factor identity mismatch")
            if row.sample_n < 0:
                raise ValueError("sample_n must be non-negative")
            health = row.health.upper()
            drift = row.drift_state.upper()

            if health not in {"EDGE_CREATING", "NEUTRAL", "EDGE_DESTROYING", "INSUFFICIENT"}:
                hard_reject = True
                reasons.append("UNKNOWN_FACTOR_HEALTH")
            if drift not in {"STABLE", "WATCH", "QUARANTINE_CANDIDATE", "INSUFFICIENT"}:
                hard_reject = True
                reasons.append("UNKNOWN_DRIFT_STATE")

            if health == "INSUFFICIENT" or drift == "INSUFFICIENT":
                reasons.append("INSUFFICIENT_FACTOR_EVIDENCE")
                global_reasons.append(f"{factor}:INSUFFICIENT_FACTOR_EVIDENCE")
            elif drift == "QUARANTINE_CANDIDATE" or health == "EDGE_DESTROYING":
                target = base - destructive_step
                reasons.append(
                    "DRIFT_QUARANTINE_CANDIDATE"
                    if drift == "QUARANTINE_CANDIDATE"
                    else "EDGE_DESTROYING_FACTOR"
                )
            elif drift == "WATCH":
                target = base - watch_step
                reasons.append("DRIFT_WATCH_REDUCE_FOR_SHADOW")
            elif health == "EDGE_CREATING" and drift == "STABLE":
                target = base + stable_edge_step
                reasons.append("STABLE_EDGE_CREATING_FACTOR")
            else:
                reasons.append("NO_SHADOW_CHANGE")

        target = _bounded(target, min_multiplier, max_multiplier)
        delta = target - base
        if abs(delta) > max_step + 1e-12:
            target = base + (max_step if delta > 0 else -max_step)
            target = _bounded(target, min_multiplier, max_multiplier)
            reasons.append("MAX_STEP_CLIPPED")

        changes.append(
            FactorInfluenceChange(
                factor=factor,
                current_multiplier=round(base, 6),
                proposed_multiplier=round(target, 6),
                delta=round(target - base, 6),
                reason_codes=tuple(dict.fromkeys(reasons)),
            )
        )

    if hard_reject:
        state = InfluenceProposalState.REJECT
        global_reasons.append("INVALID_FACTOR_STATE")
    elif global_reasons:
        state = InfluenceProposalState.HOLD
    else:
        state = InfluenceProposalState.SHADOW_ELIGIBLE

    return FactorInfluenceProposal(
        state=state,
        changes=tuple(changes),
        reason_codes=tuple(dict.fromkeys(global_reasons)),
    )
