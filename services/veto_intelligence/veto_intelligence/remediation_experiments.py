from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Mapping

EXPERIMENT_VERSION = "remediation-experiment-v1"


@dataclass(frozen=True, slots=True)
class ExperimentPolicy:
    experiment_id: str
    problem_class: str
    champion_playbook: str
    challenger_playbook: str
    rollout_pct: float
    max_cases: int
    min_cases_before_review: int
    stop_regression_rate: float
    eligibility: Mapping[str, object]


@dataclass(frozen=True, slots=True)
class AssignmentResult:
    eligible: bool
    arm: str
    bucket: float | None
    reason: str
    methodology_version: str = EXPERIMENT_VERSION


def _matches(eligibility: Mapping[str, object], signals: Mapping[str, object]) -> bool:
    for key, expected in eligibility.items():
        observed = signals.get(key)
        if isinstance(expected, (list, tuple, set)):
            if observed not in expected:
                return False
        elif observed != expected:
            return False
    return True


def assign_experiment(policy: ExperimentPolicy, case_id: str, signals: Mapping[str, object]) -> AssignmentResult:
    if not 0.0 < policy.rollout_pct <= 100.0:
        return AssignmentResult(False, "CHAMPION", None, "invalid_rollout")
    if not _matches(policy.eligibility, signals):
        return AssignmentResult(False, "CHAMPION", None, "not_eligible")
    digest = hashlib.sha256(f"{policy.experiment_id}:{case_id}".encode("utf-8")).digest()
    bucket = int.from_bytes(digest[:8], "big") / float(2**64) * 100.0
    arm = "CHALLENGER" if bucket < policy.rollout_pct else "CHAMPION"
    return AssignmentResult(True, arm, round(bucket, 6), "eligible")


def should_pause_experiment(*, challenger_cases: int, challenger_regression_rate: float | None, stop_regression_rate: float) -> tuple[bool, str]:
    if challenger_cases < 5 or challenger_regression_rate is None:
        return False, "insufficient_guardrail_sample"
    if challenger_regression_rate >= stop_regression_rate:
        return True, "regression_stop_loss"
    return False, "within_guardrails"
