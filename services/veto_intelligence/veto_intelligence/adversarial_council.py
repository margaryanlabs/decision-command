from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from enum import StrEnum
from typing import Mapping, Sequence

ADVERSARIAL_COUNCIL_VERSION = "adversarial-council-v1"


class CouncilRole(StrEnum):
    BULL = "BULL"
    BEAR = "BEAR"
    RISK = "RISK"
    REGIME = "REGIME"
    EXECUTION = "EXECUTION"
    CONTRARIAN = "CONTRARIAN"


class CouncilState(StrEnum):
    READY = "READY"
    SPLIT = "SPLIT"
    RISK_BLOCK = "RISK_BLOCK"
    INSUFFICIENT = "INSUFFICIENT"


@dataclass(frozen=True, slots=True)
class CouncilOpinion:
    role: CouncilRole
    direction_score: float | None
    confidence: float
    recommends_block: bool
    reason_codes: tuple[str, ...]
    evidence_references: tuple[str, ...]
    model_version: str


@dataclass(frozen=True, slots=True)
class CouncilAssessment:
    state: CouncilState
    consensus_direction: float | None
    directional_spread: float
    blocking_roles: tuple[str, ...]
    role_scores: Mapping[str, float | None]
    reason_codes: tuple[str, ...]
    assessment_key: str
    grants_decision_authority: bool = False
    grants_risk_authority: bool = False
    grants_execution_authority: bool = False
    methodology_version: str = ADVERSARIAL_COUNCIL_VERSION


def assess_adversarial_council(opinions: Sequence[CouncilOpinion]) -> CouncilAssessment:
    """Aggregate adversarial opinions as review evidence, never as authority.

    The council is intentionally downstream of evidence collection and upstream of
    VETO Decision Engine. It may expose disagreement or a risk-block recommendation,
    but cannot mutate Admission, regime, portfolio limits, Bot Control or execution.
    """
    if not opinions:
        raise ValueError("at least one council opinion is required")
    roles = [row.role for row in opinions]
    if len(roles) != len(set(roles)):
        raise ValueError("council roles must be unique")

    role_scores: dict[str, float | None] = {}
    directional: list[tuple[float, float]] = []
    blocking: list[str] = []
    reasons: list[str] = []
    for row in opinions:
        if row.direction_score is not None and not -1.0 <= float(row.direction_score) <= 1.0:
            raise ValueError("direction_score must be within -1..1")
        if not 0.0 <= float(row.confidence) <= 100.0:
            raise ValueError("confidence must be within 0..100")
        if not row.model_version.strip():
            raise ValueError("model_version is required")
        role_scores[row.role.value] = row.direction_score
        if row.direction_score is not None:
            directional.append((float(row.direction_score), max(float(row.confidence), 1.0) / 100.0))
        if row.recommends_block:
            blocking.append(row.role.value)
            reasons.append(f"{row.role.value}_RECOMMENDS_BLOCK")

    if directional:
        weight_sum = sum(weight for _, weight in directional)
        consensus = sum(score * weight for score, weight in directional) / weight_sum
        spread = max(score for score, _ in directional) - min(score for score, _ in directional)
    else:
        consensus = None
        spread = 0.0

    if blocking:
        state = CouncilState.RISK_BLOCK
    elif len(directional) < 2:
        state = CouncilState.INSUFFICIENT
        reasons.append("INSUFFICIENT_DIRECTIONAL_ROLES")
    elif spread >= 1.0:
        state = CouncilState.SPLIT
        reasons.append("ADVERSARIAL_COUNCIL_SPLIT")
    else:
        state = CouncilState.READY
        reasons.append("ADVERSARIAL_COUNCIL_READY")

    payload = {
        "opinions": [
            {
                "role": row.role.value,
                "direction_score": row.direction_score,
                "confidence": row.confidence,
                "recommends_block": row.recommends_block,
                "reason_codes": row.reason_codes,
                "evidence_references": row.evidence_references,
                "model_version": row.model_version,
            }
            for row in sorted(opinions, key=lambda item: item.role.value)
        ],
        "version": ADVERSARIAL_COUNCIL_VERSION,
    }
    key = hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()

    return CouncilAssessment(
        state=state,
        consensus_direction=None if consensus is None else round(consensus, 6),
        directional_spread=round(spread, 6),
        blocking_roles=tuple(sorted(blocking)),
        role_scores=role_scores,
        reason_codes=tuple(dict.fromkeys(reasons)),
        assessment_key=key,
    )
