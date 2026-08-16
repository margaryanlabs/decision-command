from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

SwitchAction = Literal["KEEP", "SWITCH_TO_CANARY", "SWITCH_TO_CONTROL", "BLOCK"]


@dataclass(frozen=True)
class ContextSwitchEvidence:
    current_policy: str
    desired_policy: str
    stable_windows: int
    context_confidence: float
    safety_degraded: bool = False
    provenance_ok: bool = True


@dataclass(frozen=True)
class ContextSwitchDecision:
    action: SwitchAction
    reason: str


def decide_context_switch(
    evidence: ContextSwitchEvidence,
    *,
    canary_stable_windows: int = 3,
    min_canary_confidence: float = 0.80,
) -> ContextSwitchDecision:
    if not evidence.provenance_ok:
        return ContextSwitchDecision("BLOCK", "invalid_context_provenance")

    if evidence.safety_degraded:
        if evidence.current_policy == "CONTROL":
            return ContextSwitchDecision("KEEP", "already_on_safe_control")
        return ContextSwitchDecision("SWITCH_TO_CONTROL", "safety_degradation")

    if evidence.current_policy == evidence.desired_policy:
        return ContextSwitchDecision("KEEP", "policy_already_matches_context")

    # Fail-safe direction is immediate. Moving back to control never waits for
    # hysteresis confirmation.
    if evidence.desired_policy == "CONTROL":
        return ContextSwitchDecision("SWITCH_TO_CONTROL", "context_requires_control")

    # Moving into the new architecture requires persistence and confidence to
    # avoid flapping on noisy context boundaries.
    if evidence.desired_policy == "CANARY":
        if evidence.stable_windows < canary_stable_windows:
            return ContextSwitchDecision("KEEP", "canary_context_not_stable_long_enough")
        if evidence.context_confidence < min_canary_confidence:
            return ContextSwitchDecision("KEEP", "canary_context_confidence_too_low")
        return ContextSwitchDecision("SWITCH_TO_CANARY", "stable_portable_context")

    return ContextSwitchDecision("BLOCK", "unknown_desired_policy")
