from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping


PASSPORT_VERSION = "model-passport-v1"


@dataclass(slots=True, frozen=True)
class ModelPassport:
    model_version: str
    trust_state: str
    decision_quality_score: float | None
    verified_decisions: int
    evidence_coverage_score: float | None
    regimes_observed: int
    known_weaknesses: tuple[str, ...]
    proof_status: str
    data_dependencies: tuple[str, ...]
    shadow_challengers: tuple[str, ...]
    methodology_version: str = PASSPORT_VERSION


def build_model_passport(
    *,
    model_version: str,
    quality_status: str,
    quality_score: float | None,
    verified_decisions: int,
    component_scores: Mapping[str, float | None],
    regimes_observed: int,
    data_dependencies: tuple[str, ...],
    shadow_challengers: tuple[str, ...] = (),
    minimum_verified: int = 100,
    minimum_regimes: int = 3,
) -> ModelPassport:
    weaknesses: list[str] = []
    for name, value in component_scores.items():
        if value is None:
            weaknesses.append(f"{name}: insufficient evidence")
        elif value < 50:
            weaknesses.append(f"{name}: weak ({value:.1f}/100)")
        elif value < 70:
            weaknesses.append(f"{name}: watch ({value:.1f}/100)")

    if verified_decisions < minimum_verified:
        proof_status = "INSUFFICIENT_SAMPLE"
    elif regimes_observed < minimum_regimes:
        proof_status = "INSUFFICIENT_REGIME_COVERAGE"
    elif quality_status != "OBSERVED" or quality_score is None:
        proof_status = "NOT_QUALIFIED"
    else:
        proof_status = "VERIFIED_TRACK_RECORD"

    if proof_status != "VERIFIED_TRACK_RECORD":
        trust_state = "RESEARCH"
    elif weaknesses:
        trust_state = "PILOT_READY"
    else:
        trust_state = "INSTITUTIONAL_REVIEW_READY"

    coverage = component_scores.get("coverage")
    return ModelPassport(
        model_version=model_version,
        trust_state=trust_state,
        decision_quality_score=quality_score,
        verified_decisions=verified_decisions,
        evidence_coverage_score=coverage,
        regimes_observed=regimes_observed,
        known_weaknesses=tuple(weaknesses),
        proof_status=proof_status,
        data_dependencies=tuple(sorted(set(data_dependencies))),
        shadow_challengers=tuple(sorted(set(shadow_challengers))),
    )
