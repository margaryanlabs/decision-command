from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
import json
from typing import Mapping


@dataclass(frozen=True)
class ModelWeightVersion:
    version_id: str
    parent_version_id: str | None
    weights: tuple[tuple[str, Decimal], ...]
    weights_hash: str
    promoted_from_challenger: str | None = None


def _canonical_weights(weights: Mapping[str, Decimal]) -> tuple[tuple[str, Decimal], ...]:
    if not weights:
        raise ValueError("weights must not be empty")
    if any(value < 0 for value in weights.values()):
        raise ValueError("weights must be non-negative")
    total = sum(weights.values(), Decimal("0"))
    if total <= 0:
        raise ValueError("at least one positive weight is required")
    normalized = {key: value / total for key, value in weights.items()}
    return tuple(sorted(normalized.items()))


def _hash_weights(weights: tuple[tuple[str, Decimal], ...]) -> str:
    payload = json.dumps([(key, str(value)) for key, value in weights], separators=(",", ":"))
    return sha256(payload.encode("utf-8")).hexdigest()


def create_weight_version(
    *,
    version_id: str,
    weights: Mapping[str, Decimal],
    parent_version_id: str | None = None,
    promoted_from_challenger: str | None = None,
) -> ModelWeightVersion:
    if not version_id.strip():
        raise ValueError("version_id is required")
    canonical = _canonical_weights(weights)
    return ModelWeightVersion(
        version_id=version_id,
        parent_version_id=parent_version_id,
        weights=canonical,
        weights_hash=_hash_weights(canonical),
        promoted_from_challenger=promoted_from_challenger,
    )


def verify_weight_version(version: ModelWeightVersion) -> bool:
    return version.weights_hash == _hash_weights(version.weights)


def rollback_target(
    *,
    current: ModelWeightVersion,
    versions: Mapping[str, ModelWeightVersion],
) -> ModelWeightVersion:
    if current.parent_version_id is None:
        raise ValueError("current version has no rollback parent")
    try:
        target = versions[current.parent_version_id]
    except KeyError as exc:
        raise KeyError("rollback parent version is unavailable") from exc
    if not verify_weight_version(target):
        raise ValueError("rollback target failed integrity verification")
    return target
