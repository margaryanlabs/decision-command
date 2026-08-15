from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

NoveltyState = Literal["NOVEL", "PARTIAL_REDUNDANCY", "REDUNDANT", "INSUFFICIENT"]


@dataclass(frozen=True)
class ResearchKnowledgeTarget:
    experiment_id: str
    target_keys: tuple[str, ...]
    information_efficiency: Decimal
    requested_multiplier: Decimal


@dataclass(frozen=True)
class ResearchNoveltyDecision:
    experiment_id: str
    state: NoveltyState
    overlap_ratio: Decimal
    novelty_multiplier: Decimal
    reason: str


def assess_research_novelty(targets: Sequence[ResearchKnowledgeTarget]) -> tuple[ResearchNoveltyDecision, ...]:
    """Penalize experiments that consume capital to answer substantially the same question.

    Higher-efficiency experiments claim shared knowledge targets first. Later experiments only
    receive credit for the marginal fraction of uncertainty that remains unique to them.
    """
    clean: list[ResearchKnowledgeTarget] = []
    seen_ids: set[str] = set()
    duplicates: set[str] = set()
    for t in targets:
        if t.experiment_id in seen_ids:
            duplicates.add(t.experiment_id)
        seen_ids.add(t.experiment_id)
        clean.append(t)

    ordered = sorted(clean, key=lambda x: (-Decimal(x.information_efficiency), x.experiment_id))
    claimed: set[str] = set()
    out: list[ResearchNoveltyDecision] = []

    for t in ordered:
        if t.experiment_id in duplicates:
            out.append(ResearchNoveltyDecision(t.experiment_id, "INSUFFICIENT", Decimal("1"), Decimal("0"), "duplicate experiment_id invalidates novelty attribution"))
            continue

        keys = set(k for k in t.target_keys if k)
        if not keys:
            out.append(ResearchNoveltyDecision(t.experiment_id, "INSUFFICIENT", Decimal("1"), Decimal("0"), "experiment has no registered knowledge targets"))
            continue

        overlap = Decimal(len(keys & claimed)) / Decimal(len(keys))
        unique_fraction = Decimal("1") - overlap
        if overlap >= Decimal("0.80"):
            state: NoveltyState = "REDUNDANT"
            multiplier = Decimal("0.10")
            reason = "most registered knowledge targets are already covered by higher-efficiency experiments"
        elif overlap >= Decimal("0.40"):
            state = "PARTIAL_REDUNDANCY"
            multiplier = max(Decimal("0.25"), unique_fraction)
            reason = "experiment partly duplicates higher-efficiency research and is capped to marginal learning value"
        else:
            state = "NOVEL"
            multiplier = Decimal("1.00")
            reason = "experiment contributes mostly distinct information to the research portfolio"

        claimed.update(keys)
        out.append(ResearchNoveltyDecision(t.experiment_id, state, overlap, multiplier, reason))

    return tuple(sorted(out, key=lambda x: x.experiment_id))
