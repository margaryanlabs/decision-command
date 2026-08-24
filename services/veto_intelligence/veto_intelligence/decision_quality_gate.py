from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from enum import StrEnum
from typing import Iterable

from .factor_drift import FactorDriftAssessment, FactorDriftState
from .proof_of_edge import ProofReport, ProofVerdict


class DecisionQualityAuthority(StrEnum):
    BLOCK = "BLOCK"
    SHADOW_ONLY = "SHADOW_ONLY"
    REDUCED = "REDUCED"
    NORMAL = "NORMAL"


@dataclass(frozen=True)
class DecisionQualityDirective:
    authority: DecisionQualityAuthority
    confidence_multiplier: Decimal
    reason_codes: tuple[str, ...]
    quarantined_factors: tuple[str, ...]
    watched_factors: tuple[str, ...]


def evaluate_decision_quality(
    *,
    proof: ProofReport,
    factor_drift: Iterable[FactorDriftAssessment],
    watch_multiplier: Decimal = Decimal("0.75"),
) -> DecisionQualityDirective:
    rows = tuple(factor_drift)
    quarantined = tuple(sorted(row.factor for row in rows if row.state is FactorDriftState.QUARANTINE))
    watched = tuple(sorted(row.factor for row in rows if row.state is FactorDriftState.WATCH))
    reasons: list[str] = []

    if proof.verdict is ProofVerdict.WEAK:
        return DecisionQualityDirective(
            DecisionQualityAuthority.BLOCK,
            Decimal("0"),
            ("PROOF_WEAK",),
            quarantined,
            watched,
        )
    if proof.verdict is ProofVerdict.INSUFFICIENT:
        return DecisionQualityDirective(
            DecisionQualityAuthority.SHADOW_ONLY,
            Decimal("0"),
            ("PROOF_INSUFFICIENT",),
            quarantined,
            watched,
        )
    if quarantined:
        reasons.extend(f"FACTOR_QUARANTINED:{factor}" for factor in quarantined)
        return DecisionQualityDirective(
            DecisionQualityAuthority.REDUCED,
            Decimal("0.50"),
            tuple(reasons),
            quarantined,
            watched,
        )
    if watched:
        reasons.extend(f"FACTOR_WATCH:{factor}" for factor in watched)
        return DecisionQualityDirective(
            DecisionQualityAuthority.REDUCED,
            watch_multiplier,
            tuple(reasons),
            quarantined,
            watched,
        )
    return DecisionQualityDirective(
        DecisionQualityAuthority.NORMAL,
        Decimal("1"),
        (),
        quarantined,
        watched,
    )
