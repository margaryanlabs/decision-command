from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Mapping, Sequence, Literal

from .cross_asset_knowledge_revalidation import RevalidationDecision

Action = Literal["NO_TRADE", "REDUCE", "ALLOW"]


@dataclass(frozen=True)
class StrategyRecoveryDecision:
    strategy_id: str
    action: Action
    size_multiplier: Decimal
    blocking_hypotheses: tuple[str, ...]
    probation_hypotheses: tuple[str, ...]
    reason: str


def gate_strategy_recovery(
    strategy_id: str,
    required_hypotheses: Sequence[str],
    recoveries: Mapping[str, RevalidationDecision],
    *,
    upstream_size_multiplier: Decimal,
) -> StrategyRecoveryDecision:
    cap = max(Decimal("0"), min(Decimal("1"), Decimal(upstream_size_multiplier)))
    blocking: list[str] = []
    probation: list[str] = []
    recovery_cap = Decimal("1")

    for hypothesis_id in required_hypotheses:
        decision = recoveries.get(hypothesis_id)
        if decision is None or decision.state in {"BLOCKED", "ROOT_RECOVERING", "DEPENDENCY_RECOVERING"}:
            blocking.append(hypothesis_id)
            continue
        if decision.state == "PROBATION":
            probation.append(hypothesis_id)
            recovery_cap = min(recovery_cap, Decimal(decision.allowance_multiplier))

    if blocking:
        return StrategyRecoveryDecision(
            strategy_id,
            "NO_TRADE",
            Decimal("0"),
            tuple(sorted(blocking)),
            tuple(sorted(probation)),
            "knowledge recovery incomplete; hard dependency remains blocked",
        )

    output = min(cap, recovery_cap)
    if probation:
        return StrategyRecoveryDecision(
            strategy_id,
            "REDUCE",
            output,
            (),
            tuple(sorted(probation)),
            "knowledge chain is in probation; reduced allocation only",
        )

    return StrategyRecoveryDecision(strategy_id, "ALLOW", cap, (), (), "all required knowledge dependencies restored")
