from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from itertools import combinations
from math import factorial
from typing import Literal, Mapping, Sequence

AttributionState = Literal["COMPLETE", "INSUFFICIENT", "CONFOUNDED"]


@dataclass(frozen=True)
class AblationCoalitionResult:
    enabled_dimensions: tuple[str, ...]
    mean_edge_bps: Decimal
    sample_size: int


@dataclass(frozen=True)
class ComponentAttribution:
    dimension: str
    shapley_edge_bps: Decimal
    contribution_share: Decimal
    inherit_recommended: bool


@dataclass(frozen=True)
class MutationAttributionAssessment:
    state: AttributionState
    baseline_edge_bps: Decimal
    full_edge_bps: Decimal
    total_incremental_edge_bps: Decimal
    interaction_residual_bps: Decimal
    components: tuple[ComponentAttribution, ...]
    reason: str


def _key(items: Sequence[str]) -> tuple[str, ...]:
    return tuple(sorted(set(items)))


def _required_coalitions(dimensions: Sequence[str]) -> set[tuple[str, ...]]:
    dims = tuple(sorted(set(dimensions)))
    out: set[tuple[str, ...]] = set()
    for r in range(len(dims) + 1):
        for subset in combinations(dims, r):
            out.add(tuple(subset))
    return out


def assess_mutation_attribution(
    changed_dimensions: Sequence[str],
    coalition_results: Sequence[AblationCoalitionResult],
    *,
    min_samples_per_coalition: int = 30,
    min_component_edge_bps: Decimal = Decimal("0.50"),
    min_component_share: Decimal = Decimal("0.10"),
    max_interaction_residual_bps: Decimal = Decimal("1.00"),
) -> MutationAttributionAssessment:
    """Compute exact Shapley attribution for a bounded 2-4 dimension successor mutation.

    Exact attribution intentionally requires every coalition for the changed dimensions.
    Missing ablations fail closed rather than assigning credit from observational guesses.
    """
    dims = tuple(sorted(set(changed_dimensions)))
    if len(dims) < 2 or len(dims) > 4:
        return MutationAttributionAssessment(
            "INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), (),
            "exact mutation attribution is only defined for controlled 2-4 dimension successor mutations",
        )

    by_key: dict[tuple[str, ...], AblationCoalitionResult] = {}
    for result in coalition_results:
        k = _key(result.enabled_dimensions)
        if any(x not in dims for x in k):
            continue
        previous = by_key.get(k)
        if previous is not None:
            return MutationAttributionAssessment(
                "CONFOUNDED", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), (),
                f"duplicate ablation coalition detected for {k}",
            )
        by_key[k] = result

    required = _required_coalitions(dims)
    missing = sorted(required - set(by_key))
    if missing:
        return MutationAttributionAssessment(
            "INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), (),
            f"missing required controlled ablation coalitions: {missing}",
        )

    thin = [k for k in required if by_key[k].sample_size < min_samples_per_coalition]
    if thin:
        return MutationAttributionAssessment(
            "INSUFFICIENT", Decimal("0"), Decimal("0"), Decimal("0"), Decimal("0"), (),
            f"ablation coalitions lack independent sample depth: {sorted(thin)}",
        )

    n = len(dims)
    values: Mapping[tuple[str, ...], Decimal] = {k: by_key[k].mean_edge_bps for k in required}
    baseline = values[()]
    full = values[dims]
    incremental = full - baseline

    shapley: dict[str, Decimal] = {}
    denom = Decimal(factorial(n))
    for dim in dims:
        others = tuple(x for x in dims if x != dim)
        phi = Decimal("0")
        for r in range(len(others) + 1):
            for subset in combinations(others, r):
                s = tuple(sorted(subset))
                with_dim = tuple(sorted((*subset, dim)))
                weight = Decimal(factorial(len(s)) * factorial(n - len(s) - 1)) / denom
                phi += weight * (values[with_dim] - values[s])
        shapley[dim] = phi

    explained = sum(shapley.values(), Decimal("0"))
    residual = incremental - explained
    if abs(residual) > max_interaction_residual_bps:
        return MutationAttributionAssessment(
            "CONFOUNDED", baseline, full, incremental, residual, (),
            "ablation attribution does not reconcile with full successor edge within tolerance",
        )

    magnitude = sum((max(Decimal("0"), v) for v in shapley.values()), Decimal("0"))
    components: list[ComponentAttribution] = []
    for dim in dims:
        value = shapley[dim]
        share = max(Decimal("0"), value) / magnitude if magnitude > 0 else Decimal("0")
        inherit = value >= min_component_edge_bps and share >= min_component_share
        components.append(ComponentAttribution(dim, value, share, inherit))

    return MutationAttributionAssessment(
        "COMPLETE", baseline, full, incremental, residual, tuple(components),
        "exact controlled-ablation Shapley attribution completed for successor mutation",
    )
