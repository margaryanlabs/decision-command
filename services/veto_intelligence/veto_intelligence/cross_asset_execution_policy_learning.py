from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Literal, Sequence

Driver = Literal["SPREAD", "FEES", "SLIPPAGE", "MARKET_IMPACT", "LATENCY", "RECOVERY", "ROUTING_BENEFIT"]
LearningState = Literal["STABLE", "ADAPT", "RESTRICT", "BLOCKED", "INSUFFICIENT"]


@dataclass(frozen=True)
class AttributionOutcome:
    group_id: str
    venue: str
    dominant_driver: Driver
    total_cost_bps: Decimal
    provenance_hash: str


@dataclass(frozen=True)
class ExecutionPolicyLearningDecision:
    state: LearningState
    participation_multiplier: Decimal
    venue_latency_penalty_bps: Decimal
    recovery_strictness_multiplier: Decimal
    routing_diversification_required: bool
    dominant_driver: Driver | None
    supporting_groups: int
    reason: str


def learn_execution_policy(
    outcomes: Sequence[AttributionOutcome],
    *,
    min_groups: int = 8,
    dominant_share_threshold: Decimal = Decimal("0.50"),
    severe_share_threshold: Decimal = Decimal("0.70"),
) -> ExecutionPolicyLearningDecision:
    if not outcomes:
        return ExecutionPolicyLearningDecision("INSUFFICIENT", Decimal("1"), Decimal("0"), Decimal("1"), False, None, 0, "no closed execution groups available")

    ids = [o.group_id for o in outcomes]
    prov = [o.provenance_hash for o in outcomes]
    if len(ids) != len(set(ids)) or len(prov) != len(set(prov)) or any(not p for p in prov):
        return ExecutionPolicyLearningDecision("BLOCKED", Decimal("0"), Decimal("0"), Decimal("2"), True, None, len(outcomes), "duplicate group/provenance contaminates execution learning")

    if len(outcomes) < min_groups:
        return ExecutionPolicyLearningDecision("INSUFFICIENT", Decimal("1"), Decimal("0"), Decimal("1"), False, None, len(outcomes), "insufficient independent closed groups for policy learning")

    counts: dict[Driver, int] = {}
    for o in outcomes:
        counts[o.dominant_driver] = counts.get(o.dominant_driver, 0) + 1
    driver = max(counts, key=counts.get)
    share = Decimal(counts[driver]) / Decimal(len(outcomes))

    if share < dominant_share_threshold or driver == "ROUTING_BENEFIT":
        return ExecutionPolicyLearningDecision("STABLE", Decimal("1"), Decimal("0"), Decimal("1"), False, driver, len(outcomes), "no persistent harmful execution-cost driver dominates recent groups")

    severe = share >= severe_share_threshold
    if driver in {"MARKET_IMPACT", "SLIPPAGE"}:
        return ExecutionPolicyLearningDecision("RESTRICT" if severe else "ADAPT", Decimal("0.50") if severe else Decimal("0.75"), Decimal("0"), Decimal("1"), True, driver, len(outcomes), "persistent impact/slippage loss requires lower participation and more diversified routing")
    if driver == "LATENCY":
        return ExecutionPolicyLearningDecision("RESTRICT" if severe else "ADAPT", Decimal("0.85"), Decimal("2.0") if severe else Decimal("1.0"), Decimal("1"), False, driver, len(outcomes), "persistent latency loss requires venue-specific latency penalty")
    if driver == "RECOVERY":
        return ExecutionPolicyLearningDecision("RESTRICT" if severe else "ADAPT", Decimal("0.80"), Decimal("0"), Decimal("2.0") if severe else Decimal("1.5"), True, driver, len(outcomes), "persistent recovery cost requires stricter reconciliation and smaller execution groups")
    if driver in {"SPREAD", "FEES"}:
        return ExecutionPolicyLearningDecision("ADAPT", Decimal("0.90"), Decimal("0"), Decimal("1"), True, driver, len(outcomes), "persistent direct trading cost requires stronger venue-cost routing preference")

    return ExecutionPolicyLearningDecision("STABLE", Decimal("1"), Decimal("0"), Decimal("1"), False, driver, len(outcomes), "no restrictive learning action required")
