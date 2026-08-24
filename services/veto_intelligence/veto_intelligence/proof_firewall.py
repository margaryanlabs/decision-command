from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .canary_gate import CanaryDirective, CanaryState
from .champion_challenger import TransitionDecision
from .edge_decay_detector import EdgeDecayAssessment


PROOF_FIREWALL_VERSION = "proof-firewall-v1"


class MaximumExecutionStage(StrEnum):
    PAPER = "PAPER"
    SHADOW = "SHADOW"
    ASSISTED = "ASSISTED"
    LIVE_CANARY = "LIVE_CANARY"


@dataclass(slots=True, frozen=True)
class ProofFirewallDirective:
    maximum_stage: MaximumExecutionStage
    proof_valid: bool
    reasons: tuple[str, ...]
    version: str = PROOF_FIREWALL_VERSION


def evaluate_proof_firewall(
    *,
    strategy_transition: TransitionDecision,
    edge_decay: EdgeDecayAssessment,
    canary: CanaryDirective,
) -> ProofFirewallDirective:
    reasons: list[str] = []

    if strategy_transition.action == "REVOKE" or strategy_transition.next_role == "REJECTED":
        reasons.append("STRATEGY_PROOF_REVOKED")
        return ProofFirewallDirective(MaximumExecutionStage.PAPER, False, tuple(reasons))

    if edge_decay.state == "DECAYED":
        reasons.append("EDGE_DECAYED")
        return ProofFirewallDirective(MaximumExecutionStage.PAPER, False, tuple(reasons))

    if strategy_transition.next_role != "CHAMPION":
        reasons.append("STRATEGY_NOT_CHAMPION")
        if edge_decay.state == "WATCH":
            reasons.append("EDGE_UNDER_WATCH")
        return ProofFirewallDirective(MaximumExecutionStage.SHADOW, False, tuple(reasons))

    if edge_decay.state == "WATCH":
        reasons.append("EDGE_UNDER_WATCH")
        return ProofFirewallDirective(MaximumExecutionStage.ASSISTED, True, tuple(reasons))

    if canary.state is not CanaryState.ELIGIBLE:
        reasons.extend(canary.reasons or ("CANARY_EVIDENCE_INCOMPLETE",))
        return ProofFirewallDirective(MaximumExecutionStage.ASSISTED, True, tuple(dict.fromkeys(reasons)))

    return ProofFirewallDirective(MaximumExecutionStage.LIVE_CANARY, True, ())
