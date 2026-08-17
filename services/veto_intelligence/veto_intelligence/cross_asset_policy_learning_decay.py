from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from math import exp, log
from typing import Literal, Sequence

RecoveryState = Literal["RESTRICT", "ADAPT", "STABLE", "INSUFFICIENT", "CONTAMINATED"]


@dataclass(frozen=True)
class PolicyLearningObservation:
    group_id: str
    observed_at: datetime
    dominant_driver: str
    severe: bool
    provenance_hash: str


@dataclass(frozen=True)
class PolicyLearningRecoveryDecision:
    state: RecoveryState
    participation_multiplier: Decimal
    latency_penalty_multiplier: Decimal
    recovery_strictness_multiplier: Decimal
    weighted_failure_score: Decimal
    fresh_clean_groups: int
    reason: str


def assess_policy_learning_decay(
    observations: Sequence[PolicyLearningObservation],
    *,
    prior_state: RecoveryState,
    now: datetime | None = None,
    half_life_days: Decimal = Decimal("7"),
    min_groups: int = 8,
    min_clean_for_adapt: int = 6,
    min_clean_for_stable: int = 12,
) -> PolicyLearningRecoveryDecision:
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    if half_life_days <= 0:
        raise ValueError("half_life_days must be positive")

    ids = [o.group_id for o in observations]
    prov = [o.provenance_hash for o in observations]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return _decision("CONTAMINATED", Decimal("0"), Decimal("2"), Decimal("2"), Decimal("1"), 0, "duplicate or missing execution-group provenance")
    if any(o.observed_at > now for o in observations):
        return _decision("CONTAMINATED", Decimal("0"), Decimal("2"), Decimal("2"), Decimal("1"), 0, "future-dated policy-learning observation")
    if len(observations) < min_groups:
        return _decision("INSUFFICIENT", Decimal("0.5"), Decimal("1.25"), Decimal("1.25"), Decimal("0"), 0, "not enough independent execution groups for controlled relaxation")

    decay_lambda = log(2.0) / float(half_life_days)
    weighted_bad = Decimal("0")
    weighted_total = Decimal("0")
    ordered = sorted(observations, key=lambda o: o.observed_at)
    for o in ordered:
        age_days = Decimal(str((now - o.observed_at).total_seconds() / 86400.0))
        weight = Decimal(str(exp(-decay_lambda * float(age_days))))
        weighted_total += weight
        if o.dominant_driver in {"MARKET_IMPACT", "SLIPPAGE", "LATENCY", "RECOVERY"}:
            weighted_bad += weight * (Decimal("1.5") if o.severe else Decimal("1"))

    failure_score = Decimal("0") if weighted_total == 0 else min(Decimal("1"), weighted_bad / weighted_total)

    fresh_clean = 0
    for o in reversed(ordered):
        if o.dominant_driver in {"MARKET_IMPACT", "SLIPPAGE", "LATENCY", "RECOVERY"}:
            break
        fresh_clean += 1

    # Relaxation is deliberately one stage at a time. A clean streak can never jump RESTRICT -> STABLE.
    if failure_score >= Decimal("0.45"):
        return _decision("RESTRICT", Decimal("0.5"), Decimal("1.5"), Decimal("1.5"), failure_score, fresh_clean, "recent weighted execution failures remain material")

    if prior_state == "RESTRICT":
        if fresh_clean >= min_clean_for_adapt and failure_score < Decimal("0.30"):
            return _decision("ADAPT", Decimal("0.75"), Decimal("1.25"), Decimal("1.25"), failure_score, fresh_clean, "clean fresh streak permits one-stage relaxation to ADAPT")
        return _decision("RESTRICT", Decimal("0.5"), Decimal("1.5"), Decimal("1.5"), failure_score, fresh_clean, "RESTRICT remains until a sufficiently long fresh clean streak is observed")

    if prior_state == "ADAPT":
        if fresh_clean >= min_clean_for_stable and failure_score < Decimal("0.15"):
            return _decision("STABLE", Decimal("1"), Decimal("1"), Decimal("1"), failure_score, fresh_clean, "extended fresh clean evidence permits restoration to STABLE")
        return _decision("ADAPT", Decimal("0.75"), Decimal("1.25"), Decimal("1.25"), failure_score, fresh_clean, "ADAPT remains until extended clean evidence proves recovery")

    if failure_score >= Decimal("0.25"):
        return _decision("ADAPT", Decimal("0.75"), Decimal("1.25"), Decimal("1.25"), failure_score, fresh_clean, "fresh weighted degradation requires ADAPT restrictions")
    return _decision("STABLE", Decimal("1"), Decimal("1"), Decimal("1"), failure_score, fresh_clean, "execution-policy evidence remains stable")


def _decision(state: RecoveryState, participation: Decimal, latency: Decimal, recovery: Decimal, score: Decimal, clean: int, reason: str) -> PolicyLearningRecoveryDecision:
    return PolicyLearningRecoveryDecision(state, participation, latency, recovery, score, clean, reason)
