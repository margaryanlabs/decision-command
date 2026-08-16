from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Literal

RolloutAction = Literal["USE_CANARY", "USE_CONTROL", "BLOCK"]


@dataclass(frozen=True)
class ContextRolloutSlice:
    context_key: str
    portability_state: str
    treatment_effect_bps: float
    critical: bool = False
    evidence_windows: int = 0
    provenance_ok: bool = True


@dataclass(frozen=True)
class ContextScopedRolloutDecision:
    context_key: str
    action: RolloutAction
    reason: str
    allocation_multiplier: float


def decide_context_rollout(
    slice_evidence: ContextRolloutSlice,
    *,
    upstream_multiplier: float,
    min_windows: int = 3,
) -> ContextScopedRolloutDecision:
    """Route a single market context to canary/control fail-closed.

    This gate never increases upstream risk. A context may use the new canary
    only when that exact context is evidenced as portable and positive.
    Otherwise it falls back to the prior control architecture; contaminated
    evidence blocks trading entirely for the context.
    """
    upstream = max(0.0, min(1.0, float(upstream_multiplier)))

    if not slice_evidence.provenance_ok:
        return ContextScopedRolloutDecision(
            slice_evidence.context_key, "BLOCK", "contaminated_context_evidence", 0.0
        )
    if slice_evidence.evidence_windows < min_windows:
        return ContextScopedRolloutDecision(
            slice_evidence.context_key, "USE_CONTROL", "insufficient_context_evidence", 0.0
        )
    if slice_evidence.portability_state == "CONTAMINATED":
        return ContextScopedRolloutDecision(
            slice_evidence.context_key, "BLOCK", "contaminated_portability_state", 0.0
        )
    if slice_evidence.portability_state == "PORTABLE" and slice_evidence.treatment_effect_bps > 0:
        return ContextScopedRolloutDecision(
            slice_evidence.context_key, "USE_CANARY", "exact_context_portable", upstream
        )

    # Critical contexts with non-positive treatment effect must explicitly
    # stay on the old architecture. We do not globally kill the new change.
    if slice_evidence.critical and slice_evidence.treatment_effect_bps <= 0:
        return ContextScopedRolloutDecision(
            slice_evidence.context_key, "USE_CONTROL", "critical_context_not_portable", 0.0
        )

    return ContextScopedRolloutDecision(
        slice_evidence.context_key, "USE_CONTROL", "context_not_proven_for_canary", 0.0
    )


def build_context_rollout_map(
    slices: Iterable[ContextRolloutSlice],
    *,
    upstream_multiplier: float,
    min_windows: int = 3,
) -> dict[str, ContextScopedRolloutDecision]:
    out: dict[str, ContextScopedRolloutDecision] = {}
    for item in slices:
        if item.context_key in out:
            # Duplicate policy rows are ambiguous and therefore fail-closed.
            out[item.context_key] = ContextScopedRolloutDecision(
                item.context_key, "BLOCK", "duplicate_context_policy", 0.0
            )
            continue
        out[item.context_key] = decide_context_rollout(
            item, upstream_multiplier=upstream_multiplier, min_windows=min_windows
        )
    return out
