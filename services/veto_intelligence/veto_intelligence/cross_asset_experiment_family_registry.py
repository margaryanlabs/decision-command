from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Literal, Sequence

FamilyState = Literal["REGISTERED", "FROZEN", "INVALID"]


@dataclass(frozen=True)
class RegisteredExperimentFamily:
    family_id: str
    hypothesis_ids: tuple[str, ...]
    experiment_budget: int
    alpha: Decimal
    registration_hash: str
    state: FamilyState
    reason: str


def register_experiment_family(
    family_id: str,
    hypothesis_ids: Sequence[str],
    *,
    experiment_budget: int = 24,
    alpha: Decimal = Decimal("0.05"),
) -> RegisteredExperimentFamily:
    clean = tuple(sorted(set(hypothesis_ids)))
    if not family_id or not clean:
        return RegisteredExperimentFamily(family_id, clean, experiment_budget, alpha, "", "INVALID", "family id and at least one hypothesis are required")
    if len(clean) > experiment_budget:
        return RegisteredExperimentFamily(family_id, clean, experiment_budget, alpha, "", "INVALID", "registered hypothesis set exceeds experiment budget")
    payload = f"{family_id}|{','.join(clean)}|{experiment_budget}|{alpha}"
    digest = sha256(payload.encode("utf-8")).hexdigest()
    return RegisteredExperimentFamily(family_id, clean, experiment_budget, alpha, digest, "REGISTERED", "experiment family registered before outcome review")


def verify_frozen_family(
    registered: RegisteredExperimentFamily,
    observed_hypothesis_ids: Sequence[str],
) -> RegisteredExperimentFamily:
    if registered.state == "INVALID":
        return registered
    observed = tuple(sorted(set(observed_hypothesis_ids)))
    if observed != registered.hypothesis_ids:
        return RegisteredExperimentFamily(
            registered.family_id,
            registered.hypothesis_ids,
            registered.experiment_budget,
            registered.alpha,
            registered.registration_hash,
            "INVALID",
            "observed hypothesis family differs from preregistered family; post-hoc expansion or omission is blocked",
        )
    return RegisteredExperimentFamily(
        registered.family_id,
        registered.hypothesis_ids,
        registered.experiment_budget,
        registered.alpha,
        registered.registration_hash,
        "FROZEN",
        "observed hypotheses exactly match preregistered experiment family",
    )
