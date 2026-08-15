from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Mapping, Sequence, Literal

DriftState = Literal["IN_DISTRIBUTION", "WATCH", "OOD"]


@dataclass(frozen=True)
class FeatureBaseline:
    mean: Decimal
    std: Decimal
    p01: Decimal
    p99: Decimal


@dataclass(frozen=True)
class DriftAssessment:
    state: DriftState
    score: Decimal
    breached_features: tuple[str, ...]
    reason: str


def _z(value: Decimal, baseline: FeatureBaseline) -> Decimal:
    std = max(abs(baseline.std), Decimal("0.000001"))
    return abs(value - baseline.mean) / std


def assess_context_drift(
    current: Mapping[str, Decimal],
    baseline: Mapping[str, FeatureBaseline],
    *,
    watch_z: Decimal = Decimal("2.5"),
    ood_z: Decimal = Decimal("4.0"),
    min_features: int = 3,
) -> DriftAssessment:
    shared = sorted(set(current).intersection(baseline))
    if len(shared) < min_features:
        return DriftAssessment("OOD", Decimal("1"), (), "insufficient baseline overlap; fail closed")

    z_scores: list[Decimal] = []
    breached: list[str] = []
    hard_tail = 0
    for name in shared:
        value = current[name]
        b = baseline[name]
        z = _z(value, b)
        z_scores.append(z)
        if z >= watch_z:
            breached.append(name)
        if value < b.p01 or value > b.p99 or z >= ood_z:
            hard_tail += 1

    rms = Decimal(str(sqrt(float(sum((z*z for z in z_scores), Decimal("0")) / Decimal(len(z_scores))))))
    score = min(Decimal("1"), rms / ood_z)
    if hard_tail >= 2 or rms >= ood_z:
        return DriftAssessment("OOD", score, tuple(breached), "market context is outside the trained distribution")
    if breached or rms >= watch_z:
        return DriftAssessment("WATCH", score, tuple(breached), "context drift detected; reduce trust and collect fresh shadow evidence")
    return DriftAssessment("IN_DISTRIBUTION", score, (), "context remains inside the trained distribution")
