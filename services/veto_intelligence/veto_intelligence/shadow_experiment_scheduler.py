from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from hashlib import sha256
from typing import Literal, Sequence

Assignment = Literal["INCUMBENT_ONLY", "PAIRED", "CLOSED"]


@dataclass(frozen=True)
class ExperimentCandidate:
    challenger_id: str
    allocation_cap: Decimal
    active: bool = True


@dataclass(frozen=True)
class EpisodeContext:
    family_id: str
    episode_id: str
    context_key: str


@dataclass(frozen=True)
class ExperimentAssignment:
    assignment: Assignment
    challenger_id: str | None
    reason: str


def _bucket(seed: str) -> Decimal:
    digest = sha256(seed.encode("utf-8")).hexdigest()
    raw = int(digest[:12], 16)
    return Decimal(raw) / Decimal(16**12 - 1)


def assign_episode(
    episode: EpisodeContext,
    candidates: Sequence[ExperimentCandidate],
    *,
    family_closed: bool = False,
) -> ExperimentAssignment:
    if family_closed:
        return ExperimentAssignment("CLOSED", None, "experiment family is closed")

    active = [c for c in candidates if c.active and c.allocation_cap > 0]
    if not active:
        return ExperimentAssignment("INCUMBENT_ONLY", None, "no active challenger allocation")

    # Deterministic routing by family + episode + frozen context key. This prevents
    # cherry-picking after outcomes are known and makes replay/restart idempotent.
    active = sorted(active, key=lambda c: c.challenger_id)
    total = sum((c.allocation_cap for c in active), Decimal("0"))
    total = min(total, Decimal("0.20"))
    draw = _bucket(f"{episode.family_id}|{episode.episode_id}|{episode.context_key}")
    if draw >= total:
        return ExperimentAssignment("INCUMBENT_ONLY", None, "episode reserved for incumbent control")

    cursor = Decimal("0")
    for candidate in active:
        share = min(candidate.allocation_cap, Decimal("0.10"))
        cursor += share
        if draw < cursor:
            return ExperimentAssignment("PAIRED", candidate.challenger_id, "deterministic paired shadow assignment")

    return ExperimentAssignment("INCUMBENT_ONLY", None, "allocation normalization fallback")
