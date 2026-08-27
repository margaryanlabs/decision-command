from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any


DUE_DILIGENCE_VERSION = "institutional-due-diligence-v1"
REQUIRED_SECTIONS = (
    "model_passport",
    "decision_quality",
    "proof_of_edge",
    "regime_robustness",
    "execution_quality",
    "data_lineage",
    "change_history",
    "shadow_governance",
)


@dataclass(slots=True, frozen=True)
class EvidenceSection:
    key: str
    status: str  # VERIFIED | PARTIAL | MISSING
    summary: str
    evidence: dict[str, Any] = field(default_factory=dict)


@dataclass(slots=True, frozen=True)
class DueDiligencePack:
    model_version: str
    generated_at: datetime
    readiness: str  # INCOMPLETE | REVIEWABLE | READY_FOR_DILIGENCE
    completeness_pct: float
    sections: tuple[EvidenceSection, ...]
    critical_gaps: tuple[str, ...]
    methodology_version: str = DUE_DILIGENCE_VERSION


def build_due_diligence_pack(model_version: str, sections: list[EvidenceSection]) -> DueDiligencePack:
    by_key = {s.key: s for s in sections}
    normalized: list[EvidenceSection] = []
    gaps: list[str] = []
    verified = 0.0
    for key in REQUIRED_SECTIONS:
        section = by_key.get(key)
        if section is None:
            section = EvidenceSection(key, "MISSING", "No verified evidence available.", {})
        normalized.append(section)
        if section.status == "VERIFIED":
            verified += 1.0
        elif section.status == "PARTIAL":
            verified += 0.5
            gaps.append(f"{key}: partial evidence")
        else:
            gaps.append(f"{key}: missing evidence")

    completeness = round(100.0 * verified / len(REQUIRED_SECTIONS), 1)
    hard_missing = [s.key for s in normalized if s.status == "MISSING"]
    if hard_missing:
        readiness = "INCOMPLETE"
    elif completeness < 100.0:
        readiness = "REVIEWABLE"
    else:
        readiness = "READY_FOR_DILIGENCE"

    return DueDiligencePack(
        model_version=model_version,
        generated_at=datetime.now(timezone.utc),
        readiness=readiness,
        completeness_pct=completeness,
        sections=tuple(normalized),
        critical_gaps=tuple(gaps),
    )
