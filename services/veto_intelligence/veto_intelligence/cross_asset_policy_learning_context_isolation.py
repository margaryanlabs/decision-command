from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

ContextLearningState = Literal["STABLE", "ADAPT", "RESTRICT", "INSUFFICIENT", "CONTAMINATED"]


@dataclass(frozen=True)
class ContextKey:
    symbol: str
    venue: str
    regime: str
    liquidity: str
    session: str


@dataclass(frozen=True)
class ContextExecutionOutcome:
    group_id: str
    context: ContextKey
    dominant_driver: str
    provenance_hash: str


@dataclass(frozen=True)
class ContextLearningDecision:
    state: ContextLearningState
    matching_groups: int
    adverse_groups: int
    participation_multiplier: Decimal
    recovery_strictness_multiplier: Decimal
    reason: str


ADVERSE_DRIVERS = {"MARKET_IMPACT", "SLIPPAGE", "LATENCY", "RECOVERY"}


def assess_context_isolated_learning(
    outcomes: Sequence[ContextExecutionOutcome],
    *,
    target_context: ContextKey,
    min_groups: int = 8,
    restrict_share: Decimal = Decimal("0.60"),
    adapt_share: Decimal = Decimal("0.35"),
) -> ContextLearningDecision:
    ids = [o.group_id for o in outcomes]
    prov = [o.provenance_hash for o in outcomes]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return ContextLearningDecision("CONTAMINATED", 0, 0, Decimal("0"), Decimal("2"), "duplicate or missing execution evidence provenance")

    matching = [o for o in outcomes if o.context == target_context]
    if len(matching) < min_groups:
        return ContextLearningDecision("INSUFFICIENT", len(matching), 0, Decimal("0"), Decimal("1.5"), "target context does not have enough independent execution groups")

    adverse = sum(1 for o in matching if o.dominant_driver in ADVERSE_DRIVERS)
    share = Decimal(adverse) / Decimal(len(matching))
    if share >= restrict_share:
        return ContextLearningDecision("RESTRICT", len(matching), adverse, Decimal("0.50"), Decimal("2.0"), "adverse execution drivers dominate this exact context")
    if share >= adapt_share:
        return ContextLearningDecision("ADAPT", len(matching), adverse, Decimal("0.75"), Decimal("1.5"), "adverse execution drivers are material in this exact context")
    return ContextLearningDecision("STABLE", len(matching), adverse, Decimal("1.0"), Decimal("1.0"), "this exact context has stable execution outcomes")
