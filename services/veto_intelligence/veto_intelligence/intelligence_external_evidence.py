from __future__ import annotations

from dataclasses import replace
from typing import Iterable

from .external_context import ContextObservation
from .intelligence_evidence_adapter import evidence_from_external_context
from .intelligence_officer import Evidence, Hypothesis, IntelligenceMission


def evidence_from_external_context_lineage(
    mission: IntelligenceMission,
    hypotheses: Iterable[Hypothesis],
    observations: Iterable[ContextObservation],
) -> tuple[Evidence, ...]:
    """Translate context to Evidence while preserving declared upstream lineage.

    The legacy adapter remains the canonical marker mapper. This wrapper only
    enriches provenance so persisted evidence can later be collapsed by the FIO
    source-independence engine. If a source maps ambiguously to multiple
    lineages in the same batch, no lineage token is attached rather than
    guessing.
    """
    observation_rows = tuple(observations)
    lineage_candidates: dict[str, set[str]] = {}
    for row in observation_rows:
        lineage = (row.source_lineage or "").strip()
        if not lineage:
            continue
        lineage_candidates.setdefault(row.source, set()).add(lineage)

    unique_lineage = {
        source: next(iter(lineages))
        for source, lineages in lineage_candidates.items()
        if len(lineages) == 1
    }
    base = evidence_from_external_context(mission, hypotheses, observation_rows)
    enriched: list[Evidence] = []
    for item in base:
        lineage = unique_lineage.get(item.source)
        if not lineage:
            enriched.append(item)
            continue
        provenance = item.provenance or "institutional_context"
        enriched.append(replace(item, provenance=f"{provenance};origin={lineage}"))
    return tuple(enriched)
