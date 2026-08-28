from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from math import exp
import re
from typing import Iterable, Protocol


class EvidenceLike(Protocol):
    evidence_id: str
    source: str
    family: str
    provenance: str | None
    observed_at: datetime
    confidence: float
    reliability: float
    half_life_seconds: float


_LINEAGE_TOKEN = re.compile(
    r"(?:^|[;,|\s])(?:origin|origin_source|primary_source|source_lineage|upstream_source)\s*[:=]\s*([^;,|\s]+)",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class SourceIndependenceReport:
    fresh_evidence_count: int
    nominal_channels: int
    independent_lineages: int
    effective_lineages: float
    independence_score: float
    max_lineage_share: float
    status: str
    lineage_counts: tuple[tuple[str, int], ...]


def _normalize(value: str) -> str:
    return " ".join(value.strip().lower().split())


def lineage_key(item: EvidenceLike) -> str:
    """Return the upstream lineage used for corroboration accounting.

    An optional runtime source_lineage attribute wins. Provenance may also
    declare an upstream origin using a small, auditable token convention. When
    neither exists we fall back conservatively to source+family: repeated
    snapshots from the same sensor family are correlated, while distinct
    internal sensor families are not forced into one bucket merely because
    they share a feature store.
    """
    explicit = getattr(item, "source_lineage", None)
    if explicit and str(explicit).strip():
        return _normalize(str(explicit))
    provenance = getattr(item, "provenance", None)
    if provenance:
        match = _LINEAGE_TOKEN.search(provenance)
        if match:
            return _normalize(match.group(1))
    return f"{_normalize(item.source)}::{_normalize(item.family)}"


def freshness_weight(item: EvidenceLike, now: datetime) -> float:
    observed = item.observed_at
    if observed.tzinfo is None:
        observed = observed.replace(tzinfo=timezone.utc)
    age = max(0.0, (now - observed).total_seconds())
    if item.half_life_seconds <= 0:
        return 0.0
    return exp(-0.6931471805599453 * age / item.half_life_seconds)


def effective_weight(item: EvidenceLike, now: datetime) -> float:
    return (
        max(0.0, min(1.0, float(item.confidence)))
        * max(0.0, min(1.0, float(item.reliability)))
        * freshness_weight(item, now)
    )


def source_independence_report(
    evidence: Iterable[EvidenceLike],
    *,
    now: datetime | None = None,
    minimum_effective_weight: float = 0.04,
) -> SourceIndependenceReport:
    now = now or datetime.now(timezone.utc)
    fresh: list[tuple[EvidenceLike, float]] = []
    for item in evidence:
        weight = effective_weight(item, now)
        if weight >= minimum_effective_weight:
            fresh.append((item, weight))

    if not fresh:
        return SourceIndependenceReport(
            fresh_evidence_count=0,
            nominal_channels=0,
            independent_lineages=0,
            effective_lineages=0.0,
            independence_score=0.0,
            max_lineage_share=0.0,
            status="NO_EVIDENCE",
            lineage_counts=(),
        )

    # A nominal channel is what an unsophisticated counter would call an
    # independent source. Distinct publishers relaying the same upstream fact
    # create multiple nominal channels but one explicit lineage.
    nominal_channels = {
        (_normalize(item.source), _normalize(item.family)) for item, _ in fresh
    }
    counts: dict[str, int] = {}
    cluster_weights: dict[str, float] = {}
    for item, weight in fresh:
        key = lineage_key(item)
        counts[key] = counts.get(key, 0) + 1
        # Repeated copies/snapshots do not linearly increase lineage weight.
        # The strongest fresh observation represents the lineage for
        # independence concentration; persistence is still visible elsewhere.
        cluster_weights[key] = max(cluster_weights.get(key, 0.0), weight)

    independent_lineages = len(cluster_weights)
    nominal_count = len(nominal_channels)
    independence_score = min(1.0, independent_lineages / max(1, nominal_count))
    total = sum(cluster_weights.values())
    shares = [value / total for value in cluster_weights.values()] if total > 0 else []
    hhi = sum(share * share for share in shares)
    effective_lineages = 0.0 if hhi <= 0 else 1.0 / hhi
    max_share = max(shares, default=0.0)

    if independent_lineages <= 1:
        status = "SINGLE_LINEAGE"
    elif nominal_count >= 2 and (independence_score < 0.67 or max_share >= 0.80):
        status = "CORRELATED"
    else:
        status = "DIVERSE"

    return SourceIndependenceReport(
        fresh_evidence_count=len(fresh),
        nominal_channels=nominal_count,
        independent_lineages=independent_lineages,
        effective_lineages=round(effective_lineages, 4),
        independence_score=round(independence_score, 4),
        max_lineage_share=round(max_share, 4),
        status=status,
        lineage_counts=tuple(sorted(counts.items(), key=lambda row: (-row[1], row[0]))),
    )


def collapse_lineage_signal(
    rows: Iterable[tuple[EvidenceLike, float, float]],
) -> tuple[float, float]:
    """Collapse (evidence, signed_signal, effective_weight) by upstream lineage.

    Within one lineage, repeated reports are combined into one weighted signal
    and the lineage contributes at most the strongest observation weight.
    This prevents syndication or duplicated collection from outvoting a truly
    independent contradictory lineage.
    """
    grouped: dict[str, list[tuple[float, float]]] = {}
    for item, signed_signal, weight in rows:
        if weight <= 0:
            continue
        grouped.setdefault(lineage_key(item), []).append((signed_signal, weight))

    weighted_signal = 0.0
    total_weight = 0.0
    for cluster in grouped.values():
        raw_total = sum(weight for _, weight in cluster)
        if raw_total <= 0:
            continue
        cluster_signal = sum(signal * weight for signal, weight in cluster) / raw_total
        cluster_weight = max(weight for _, weight in cluster)
        weighted_signal += cluster_signal * cluster_weight
        total_weight += cluster_weight
    return weighted_signal, total_weight
