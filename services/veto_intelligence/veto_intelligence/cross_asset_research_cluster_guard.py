from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Mapping, Sequence


@dataclass(frozen=True)
class ResearchRiskFingerprint:
    experiment_id: str
    symbol: str
    regime: str
    entry_family: str
    execution_family: str

    @property
    def cluster_key(self) -> str:
        return "|".join((self.symbol, self.regime, self.entry_family, self.execution_family))


@dataclass(frozen=True)
class ClusterAdjustedAllocation:
    experiment_id: str
    cluster_key: str
    input_multiplier: Decimal
    output_multiplier: Decimal
    reason: str


@dataclass(frozen=True)
class ClusterExposurePlan:
    cluster_cap: Decimal
    allocations: tuple[ClusterAdjustedAllocation, ...]
    cluster_totals: Mapping[str, Decimal]


def apply_research_cluster_caps(
    allocations: Mapping[str, Decimal],
    fingerprints: Sequence[ResearchRiskFingerprint],
    *,
    cluster_cap: Decimal = Decimal("0.06"),
) -> ClusterExposurePlan:
    """Prevent economically identical experiments from bypassing family/global controls.

    Experiments sharing symbol, regime, entry family and execution family belong to one
    correlated research-risk cluster. Capital is allocated deterministically in experiment-id
    order and total cluster exposure cannot exceed the configured cap.
    """
    cap = max(Decimal("0"), Decimal(cluster_cap))
    fp_by_id = {fp.experiment_id: fp for fp in fingerprints}
    cluster_used: dict[str, Decimal] = {}
    results: list[ClusterAdjustedAllocation] = []

    for experiment_id in sorted(allocations):
        input_multiplier = max(Decimal("0"), Decimal(allocations[experiment_id]))
        fp = fp_by_id.get(experiment_id)
        if fp is None:
            results.append(
                ClusterAdjustedAllocation(
                    experiment_id,
                    "UNMAPPED",
                    input_multiplier,
                    Decimal("0"),
                    "missing research-risk fingerprint; fail closed",
                )
            )
            continue

        key = fp.cluster_key
        remaining = max(Decimal("0"), cap - cluster_used.get(key, Decimal("0")))
        output = min(input_multiplier, remaining)
        cluster_used[key] = cluster_used.get(key, Decimal("0")) + output
        reason = (
            "allocation preserved within correlated research cluster cap"
            if output == input_multiplier
            else "allocation reduced by correlated research cluster cap"
        )
        results.append(ClusterAdjustedAllocation(experiment_id, key, input_multiplier, output, reason))

    return ClusterExposurePlan(cap, tuple(results), dict(cluster_used))
