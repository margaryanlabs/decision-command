from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Mapping, Sequence, Literal

MutationState = Literal["IDENTICAL", "COSMETIC", "MATERIAL", "DISTINCT"]


@dataclass(frozen=True)
class PolicyFingerprint:
    lineage_id: str
    entry_logic: tuple[str, ...]
    regime_filters: tuple[str, ...]
    sizing_rules: tuple[str, ...]
    leverage_rules: tuple[str, ...]
    stop_rules: tuple[str, ...]
    target_rules: tuple[str, ...]
    execution_rules: tuple[str, ...]
    parameter_vector: tuple[tuple[str, Decimal], ...]
    fingerprint_hash: str


@dataclass(frozen=True)
class MutationDistanceAssessment:
    state: MutationState
    structural_distance: Decimal
    parameter_distance: Decimal
    changed_dimensions: tuple[str, ...]
    rebirth_allowed: bool
    reason: str


def build_policy_fingerprint(
    lineage_id: str,
    *,
    entry_logic: Sequence[str],
    regime_filters: Sequence[str],
    sizing_rules: Sequence[str],
    leverage_rules: Sequence[str],
    stop_rules: Sequence[str],
    target_rules: Sequence[str],
    execution_rules: Sequence[str],
    parameters: Mapping[str, Decimal],
) -> PolicyFingerprint:
    groups = [
        tuple(sorted(set(entry_logic))),
        tuple(sorted(set(regime_filters))),
        tuple(sorted(set(sizing_rules))),
        tuple(sorted(set(leverage_rules))),
        tuple(sorted(set(stop_rules))),
        tuple(sorted(set(target_rules))),
        tuple(sorted(set(execution_rules))),
    ]
    parameter_vector = tuple(sorted((str(k), Decimal(v)) for k, v in parameters.items()))
    canonical = repr((groups, parameter_vector)).encode("utf-8")
    return PolicyFingerprint(
        lineage_id,
        groups[0], groups[1], groups[2], groups[3], groups[4], groups[5], groups[6],
        parameter_vector,
        sha256(canonical).hexdigest(),
    )


def _jaccard_distance(a: Sequence[str], b: Sequence[str]) -> Decimal:
    sa, sb = set(a), set(b)
    if not sa and not sb:
        return Decimal("0")
    union = sa | sb
    return Decimal(len(union - (sa & sb))) / Decimal(len(union))


def _parameter_distance(
    retired: tuple[tuple[str, Decimal], ...],
    candidate: tuple[tuple[str, Decimal], ...],
) -> Decimal:
    ra, ca = dict(retired), dict(candidate)
    keys = set(ra) | set(ca)
    if not keys:
        return Decimal("0")
    scores: list[Decimal] = []
    for key in keys:
        if key not in ra or key not in ca:
            scores.append(Decimal("1"))
            continue
        x, y = ra[key], ca[key]
        scale = max(abs(x), abs(y), Decimal("1"))
        scores.append(min(Decimal("1"), abs(x - y) / scale))
    return sum(scores, Decimal("0")) / Decimal(len(scores))


def assess_mutation_distance(
    retired: PolicyFingerprint,
    candidate: PolicyFingerprint,
    *,
    min_material_structural_distance: Decimal = Decimal("0.18"),
    min_distinct_structural_distance: Decimal = Decimal("0.35"),
    min_parameter_distance_if_no_structural_change: Decimal = Decimal("0.30"),
    min_changed_structural_dimensions: int = 2,
) -> MutationDistanceAssessment:
    """Reject cosmetic rebirths of tombstoned policies.

    A new name or tiny parameter change is not a new policy. Rebirth requires either
    meaningful changes across multiple structural dimensions or a large parameter-space
    move when the architecture is otherwise unchanged.
    """
    if retired.fingerprint_hash == candidate.fingerprint_hash:
        return MutationDistanceAssessment(
            "IDENTICAL", Decimal("0"), Decimal("0"), (), False,
            "candidate fingerprint is identical to the tombstoned policy",
        )

    dimensions = {
        "ENTRY": _jaccard_distance(retired.entry_logic, candidate.entry_logic),
        "REGIME": _jaccard_distance(retired.regime_filters, candidate.regime_filters),
        "SIZING": _jaccard_distance(retired.sizing_rules, candidate.sizing_rules),
        "LEVERAGE": _jaccard_distance(retired.leverage_rules, candidate.leverage_rules),
        "STOP": _jaccard_distance(retired.stop_rules, candidate.stop_rules),
        "TARGET": _jaccard_distance(retired.target_rules, candidate.target_rules),
        "EXECUTION": _jaccard_distance(retired.execution_rules, candidate.execution_rules),
    }
    structural_distance = sum(dimensions.values(), Decimal("0")) / Decimal(len(dimensions))
    changed = tuple(sorted(name for name, score in dimensions.items() if score > Decimal("0")))
    parameter_distance = _parameter_distance(retired.parameter_vector, candidate.parameter_vector)

    if structural_distance == 0:
        if parameter_distance < min_parameter_distance_if_no_structural_change:
            return MutationDistanceAssessment(
                "COSMETIC", structural_distance, parameter_distance, changed, False,
                "architecture is unchanged and parameter movement is too small to constitute a new policy",
            )
        return MutationDistanceAssessment(
            "MATERIAL", structural_distance, parameter_distance, changed, True,
            "architecture is unchanged but the parameter-space move is large enough for independent research",
        )

    if (
        structural_distance < min_material_structural_distance
        or len(changed) < min_changed_structural_dimensions
    ):
        return MutationDistanceAssessment(
            "COSMETIC", structural_distance, parameter_distance, changed, False,
            "candidate differs from the tombstoned policy in too few or too-small structural dimensions",
        )

    if structural_distance >= min_distinct_structural_distance:
        return MutationDistanceAssessment(
            "DISTINCT", structural_distance, parameter_distance, changed, True,
            "candidate is structurally distinct enough to enter successor research",
        )

    return MutationDistanceAssessment(
        "MATERIAL", structural_distance, parameter_distance, changed, True,
        "candidate has a material multi-dimensional structural mutation and may enter successor research",
    )
