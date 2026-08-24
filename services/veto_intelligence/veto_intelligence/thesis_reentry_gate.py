from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .decision_thesis_lifecycle import ThesisState
from .proof_of_edge import ProofVerdict


class ReentryAuthority(StrEnum):
    BLOCK = "BLOCK"
    SHADOW_ONLY = "SHADOW_ONLY"
    ELIGIBLE = "ELIGIBLE"


@dataclass(frozen=True)
class ReentryDecision:
    authority: ReentryAuthority
    reason_codes: tuple[str, ...]


def evaluate_reentry(
    *,
    prior_thesis_state: ThesisState,
    prior_decision_id: str,
    new_decision_id: str,
    new_thesis_id: str,
    proof_verdict: ProofVerdict,
    same_regime_proof: bool,
) -> ReentryDecision:
    reasons: list[str] = []

    if prior_thesis_state is not ThesisState.INVALIDATED:
        return ReentryDecision(ReentryAuthority.ELIGIBLE, ("PRIOR_THESIS_NOT_INVALIDATED",))

    if not new_decision_id.strip() or new_decision_id == prior_decision_id:
        reasons.append("NEW_DECISION_CYCLE_REQUIRED")
    if not new_thesis_id.strip():
        reasons.append("NEW_THESIS_REQUIRED")
    if not same_regime_proof:
        reasons.append("SAME_REGIME_PROOF_REQUIRED")
    if proof_verdict in {ProofVerdict.INSUFFICIENT, ProofVerdict.WEAK}:
        reasons.append("PROOF_NOT_CAPITAL_ELIGIBLE")

    if "NEW_DECISION_CYCLE_REQUIRED" in reasons or "NEW_THESIS_REQUIRED" in reasons:
        return ReentryDecision(ReentryAuthority.BLOCK, tuple(reasons))
    if reasons:
        return ReentryDecision(ReentryAuthority.SHADOW_ONLY, tuple(reasons))
    return ReentryDecision(ReentryAuthority.ELIGIBLE, ("NEW_DECISION_AND_PROOF_VALID",))
