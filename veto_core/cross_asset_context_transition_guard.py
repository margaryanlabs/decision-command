from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Iterable


class TransitionState(str, Enum):
    STABLE = "STABLE"
    BOUNDARY = "BOUNDARY"
    UNSTABLE = "UNSTABLE"
    CONTAMINATED = "CONTAMINATED"


class TransitionAction(str, Enum):
    KEEP = "KEEP"
    REDUCE = "REDUCE"
    WAIT = "WAIT"
    BLOCK = "BLOCK"


@dataclass(frozen=True)
class ContextCandidate:
    context_key: str
    probability: float


@dataclass(frozen=True)
class TransitionAssessment:
    state: TransitionState
    action: TransitionAction
    top_context: str | None
    runner_up_context: str | None
    top_probability: float
    probability_gap: float
    entropy_proxy: float
    size_multiplier: float
    reason: str


def assess_context_transition(
    candidates: Iterable[ContextCandidate],
    *,
    provenance_valid: bool,
    stable_probability_floor: float = 0.72,
    stable_gap_floor: float = 0.18,
    boundary_gap_floor: float = 0.08,
    boundary_size_multiplier: float = 0.10,
) -> TransitionAssessment:
    """Fail-closed boundary-zone assessment for regime/context routing.

    The guard is intentionally asymmetric: uncertain transitions may only reduce
    or eliminate risk. It never increases an upstream allowance.
    """

    rows = list(candidates)
    if not provenance_valid:
        return TransitionAssessment(
            TransitionState.CONTAMINATED,
            TransitionAction.BLOCK,
            None,
            None,
            0.0,
            0.0,
            1.0,
            0.0,
            "context classifier provenance invalid",
        )

    if len(rows) < 2:
        return TransitionAssessment(
            TransitionState.UNSTABLE,
            TransitionAction.WAIT,
            rows[0].context_key if rows else None,
            None,
            rows[0].probability if rows else 0.0,
            0.0,
            1.0,
            0.0,
            "insufficient competing context probabilities",
        )

    keys = [row.context_key for row in rows]
    if len(set(keys)) != len(keys):
        return TransitionAssessment(
            TransitionState.CONTAMINATED,
            TransitionAction.BLOCK,
            None,
            None,
            0.0,
            0.0,
            1.0,
            0.0,
            "duplicate context candidate",
        )

    if any(row.probability < 0.0 or row.probability > 1.0 for row in rows):
        return TransitionAssessment(
            TransitionState.CONTAMINATED,
            TransitionAction.BLOCK,
            None,
            None,
            0.0,
            0.0,
            1.0,
            0.0,
            "invalid context probability",
        )

    ordered = sorted(rows, key=lambda row: row.probability, reverse=True)
    top, runner_up = ordered[0], ordered[1]
    gap = top.probability - runner_up.probability
    # Bounded ambiguity proxy: 0 is decisive; values near 1 are highly ambiguous.
    entropy_proxy = max(0.0, min(1.0, 1.0 - gap))

    if top.probability >= stable_probability_floor and gap >= stable_gap_floor:
        return TransitionAssessment(
            TransitionState.STABLE,
            TransitionAction.KEEP,
            top.context_key,
            runner_up.context_key,
            top.probability,
            gap,
            entropy_proxy,
            1.0,
            "context sufficiently separated for deterministic routing",
        )

    if gap >= boundary_gap_floor:
        return TransitionAssessment(
            TransitionState.BOUNDARY,
            TransitionAction.REDUCE,
            top.context_key,
            runner_up.context_key,
            top.probability,
            gap,
            entropy_proxy,
            min(1.0, max(0.0, boundary_size_multiplier)),
            "context lies in transition boundary; only reduced-risk admission allowed",
        )

    return TransitionAssessment(
        TransitionState.UNSTABLE,
        TransitionAction.WAIT,
        top.context_key,
        runner_up.context_key,
        top.probability,
        gap,
        entropy_proxy,
        0.0,
        "context classifier is too ambiguous; wait for stabilization",
    )


def apply_transition_cap(upstream_size: float, assessment: TransitionAssessment) -> float:
    """Apply the transition layer as a pure upper-bound; it can never add risk."""

    upstream = max(0.0, upstream_size)
    if assessment.action in {TransitionAction.WAIT, TransitionAction.BLOCK}:
        return 0.0
    return min(upstream, upstream * max(0.0, min(1.0, assessment.size_multiplier)))
