from __future__ import annotations

from typing import Mapping, Sequence

from .adversarial_council import CouncilOpinion, CouncilRole

ROLE_MAP = {
    "bull": CouncilRole.BULL,
    "bear": CouncilRole.BEAR,
    "risk": CouncilRole.RISK,
    "regime": CouncilRole.REGIME,
    "execution": CouncilRole.EXECUTION,
    "contrarian": CouncilRole.CONTRARIAN,
}


def normalize_agent_opinion(raw: Mapping[str, object]) -> CouncilOpinion:
    role_name = str(raw.get("role") or "").strip().lower()
    if role_name not in ROLE_MAP:
        raise ValueError("unsupported council role")
    direction_raw = raw.get("direction_score")
    direction = None if direction_raw is None else float(direction_raw)
    confidence = float(raw.get("confidence") or 0.0)
    recommends_block = bool(raw.get("recommends_block", False))
    model_version = str(raw.get("model_version") or "").strip()
    if not model_version:
        raise ValueError("model_version is required")

    reasons_raw = raw.get("reason_codes")
    refs_raw = raw.get("evidence_references")
    reasons = tuple(str(value) for value in reasons_raw) if isinstance(reasons_raw, Sequence) and not isinstance(reasons_raw, (str, bytes)) else ()
    refs = tuple(str(value) for value in refs_raw) if isinstance(refs_raw, Sequence) and not isinstance(refs_raw, (str, bytes)) else ()

    return CouncilOpinion(
        role=ROLE_MAP[role_name],
        direction_score=direction,
        confidence=confidence,
        recommends_block=recommends_block,
        reason_codes=reasons,
        evidence_references=refs,
        model_version=model_version,
    )
