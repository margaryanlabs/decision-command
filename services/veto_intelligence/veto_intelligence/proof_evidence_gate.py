from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum

from .proof_of_edge import ProofReport, ProofVerdict


class EvidenceAuthority(StrEnum):
    REJECT = "REJECT"
    SHADOW_ONLY = "SHADOW_ONLY"
    CHALLENGER_ELIGIBLE = "CHALLENGER_ELIGIBLE"
    CHAMPION_ELIGIBLE = "CHAMPION_ELIGIBLE"


@dataclass(frozen=True)
class ProofEvidenceDirective:
    authority: EvidenceAuthority
    evidence_valid: bool
    reason_codes: tuple[str, ...]


def evaluate_proof_evidence(report: ProofReport) -> ProofEvidenceDirective:
    reasons = list(report.reasons)

    if report.verdict is ProofVerdict.INSUFFICIENT:
        if "INSUFFICIENT_SAMPLE" not in reasons:
            reasons.append("INSUFFICIENT_SAMPLE")
        return ProofEvidenceDirective(EvidenceAuthority.SHADOW_ONLY, False, tuple(dict.fromkeys(reasons)))

    if report.verdict is ProofVerdict.WEAK:
        return ProofEvidenceDirective(EvidenceAuthority.REJECT, False, tuple(dict.fromkeys(reasons or ["WEAK_PROOF"])))

    if report.verdict is ProofVerdict.VALID:
        return ProofEvidenceDirective(EvidenceAuthority.CHALLENGER_ELIGIBLE, True, ())

    if report.verdict is ProofVerdict.STRONG:
        return ProofEvidenceDirective(EvidenceAuthority.CHAMPION_ELIGIBLE, True, ())

    return ProofEvidenceDirective(EvidenceAuthority.REJECT, False, ("UNKNOWN_PROOF_VERDICT",))
