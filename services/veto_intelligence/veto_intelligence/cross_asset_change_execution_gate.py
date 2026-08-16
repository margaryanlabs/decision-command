from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

from .cross_asset_change_impact_preflight import ChangeImpactPreflight

ExecutionDecision = Literal["APPLY", "RESEARCH_ONLY", "RESTRESS_ONLY", "BLOCK"]


@dataclass(frozen=True)
class ValidationEvidence:
    validation_id: str
    validation_type: str
    passed: bool
    independent_windows: int
    provenance_valid: bool


@dataclass(frozen=True)
class StressEvidence:
    scenario: str
    passed: bool
    provenance_valid: bool


@dataclass(frozen=True)
class ChangeExecutionDecision:
    change_id: str
    decision: ExecutionDecision
    size_multiplier: Decimal
    missing_validations: tuple[str, ...]
    missing_stress_scenarios: tuple[str, ...]
    reason: str


def gate_architecture_change(
    preflight: ChangeImpactPreflight,
    validations: Sequence[ValidationEvidence],
    stress_results: Sequence[StressEvidence],
) -> ChangeExecutionDecision:
    if preflight.decision == "BLOCK":
        return ChangeExecutionDecision(preflight.change_id, "BLOCK", Decimal("0"), (), (), "preflight blocked change")

    valid_types = {
        v.validation_type
        for v in validations
        if v.passed and v.provenance_valid and v.independent_windows >= 3
    }
    passed_stress = {
        s.scenario
        for s in stress_results
        if s.passed and s.provenance_valid
    }

    missing_validations = tuple(sorted(set(preflight.required_shadow_validations) - valid_types))
    missing_stress = tuple(sorted(set(preflight.required_stress_scenarios) - passed_stress))

    if missing_validations:
        return ChangeExecutionDecision(
            preflight.change_id,
            "RESEARCH_ONLY",
            Decimal("0.02"),
            missing_validations,
            missing_stress,
            "required SHADOW validations are incomplete",
        )

    if missing_stress:
        return ChangeExecutionDecision(
            preflight.change_id,
            "RESTRESS_ONLY",
            Decimal("0"),
            (),
            missing_stress,
            "required pre-change stress scenarios are incomplete",
        )

    if preflight.decision == "ALLOW":
        return ChangeExecutionDecision(preflight.change_id, "APPLY", Decimal("1"), (), (), "proved architecture snapshot is preserved")

    return ChangeExecutionDecision(
        preflight.change_id,
        "APPLY",
        Decimal("1"),
        (),
        (),
        "all preflight-required SHADOW and stress evidence passed; change may be applied but resulting architecture requires a new proof snapshot",
    )
