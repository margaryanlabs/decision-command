from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from enum import StrEnum
from typing import Mapping, Sequence

SHADOW_MODEL_LAB_VERSION = "shadow-model-lab-v1"


class ShadowCandidateState(StrEnum):
    RESEARCH_ONLY = "RESEARCH_ONLY"
    EVALUATION_READY = "EVALUATION_READY"
    HOLD = "HOLD"


@dataclass(frozen=True, slots=True)
class ShadowCandidateSpec:
    candidate_id: str
    base_model_version: str
    provider_stack: tuple[str, ...]
    factor_overrides: Mapping[str, float]
    policy_class: str
    minimum_closed_loop_sample: int = 500


@dataclass(frozen=True, slots=True)
class ShadowCandidateAssessment:
    state: ShadowCandidateState
    candidate_id: str
    observed_closed_loop_sample: int
    provider_stack: tuple[str, ...]
    reason_codes: tuple[str, ...]
    candidate_key: str
    requires_out_of_sample_validation: bool = True
    requires_operator_approval: bool = True
    grants_model_promotion_authority: bool = False
    grants_weight_mutation_authority: bool = False
    grants_execution_authority: bool = False
    methodology_version: str = SHADOW_MODEL_LAB_VERSION


def assess_shadow_candidate(
    spec: ShadowCandidateSpec,
    *,
    observed_closed_loop_sample: int,
    available_providers: Sequence[str],
) -> ShadowCandidateAssessment:
    """Gate Kronos/FinRL/multimodel challengers to research-only evaluation.

    A candidate can become evaluation-ready only after its provider dependencies
    exist and its configured closed-loop sample threshold is reached. This object
    can never promote a model or alter production weights/execution.
    """
    if not spec.candidate_id.strip() or not spec.base_model_version.strip() or not spec.policy_class.strip():
        raise ValueError("candidate identity fields are required")
    if spec.minimum_closed_loop_sample <= 0 or observed_closed_loop_sample < 0:
        raise ValueError("sample counts must be valid")
    if not spec.provider_stack:
        raise ValueError("provider_stack is required")

    available = set(available_providers)
    missing = sorted(set(spec.provider_stack) - available)
    reasons: list[str] = []
    if missing:
        state = ShadowCandidateState.HOLD
        reasons.extend(f"MISSING_PROVIDER:{provider}" for provider in missing)
    elif observed_closed_loop_sample < spec.minimum_closed_loop_sample:
        state = ShadowCandidateState.RESEARCH_ONLY
        reasons.append("MINIMUM_CLOSED_LOOP_SAMPLE_NOT_REACHED")
    else:
        state = ShadowCandidateState.EVALUATION_READY
        reasons.append("OOS_EVALUATION_ELIGIBLE")

    payload = {
        "candidate_id": spec.candidate_id,
        "base_model_version": spec.base_model_version,
        "provider_stack": sorted(spec.provider_stack),
        "factor_overrides": dict(spec.factor_overrides),
        "policy_class": spec.policy_class,
        "minimum_closed_loop_sample": spec.minimum_closed_loop_sample,
        "version": SHADOW_MODEL_LAB_VERSION,
    }
    key = hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()

    return ShadowCandidateAssessment(
        state=state,
        candidate_id=spec.candidate_id,
        observed_closed_loop_sample=observed_closed_loop_sample,
        provider_stack=tuple(sorted(spec.provider_stack)),
        reason_codes=tuple(reasons),
        candidate_key=key,
    )
