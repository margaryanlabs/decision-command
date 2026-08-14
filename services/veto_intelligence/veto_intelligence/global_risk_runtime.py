from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Awaitable, Callable, Sequence

from .cascade_supervisor import CascadeDecision, evaluate_cascade
from .controlled_unwind import UnwindPosition, build_unwind_plan
from .cross_venue_portfolio import CrossVenuePortfolioAssessment, VenuePositionState
from .unwind_execution_coordinator import UnwindExecutionCoordinator, UnwindExecutionResult


@dataclass(frozen=True)
class GlobalRiskSnapshot:
    portfolio: CrossVenuePortfolioAssessment
    venue_positions: tuple[VenuePositionState, ...]
    unwind_positions: tuple[UnwindPosition, ...]


@dataclass(frozen=True)
class GlobalRiskActionResult:
    cascade: CascadeDecision
    unwind: UnwindExecutionResult | None


class GlobalRiskRuntime:
    """Bridge global cascade detection to verified controlled deleveraging.

    This layer never opens risk. It can only halt new risk or execute a pre-computed
    reduce-only unwind sequence when the cross-venue portfolio reaches critical stress.
    """

    def __init__(
        self,
        *,
        snapshot_provider: Callable[[], Awaitable[GlobalRiskSnapshot]],
        halt_new_risk: Callable[[str], Awaitable[None]],
        unwind_coordinator: UnwindExecutionCoordinator,
        target_effective_leverage: Decimal = Decimal("1.10"),
    ) -> None:
        self.snapshot_provider = snapshot_provider
        self.halt_new_risk = halt_new_risk
        self.unwind_coordinator = unwind_coordinator
        self.target_effective_leverage = target_effective_leverage

    async def evaluate_once(self) -> GlobalRiskActionResult:
        snapshot = await self.snapshot_provider()
        decision = evaluate_cascade(portfolio=snapshot.portfolio, positions=snapshot.venue_positions)
        if decision.action == "ALLOW":
            return GlobalRiskActionResult(decision, None)

        await self.halt_new_risk(f"CROSS_VENUE_{decision.action}:{decision.reason}")
        if decision.action == "HALT_NEW_RISK":
            return GlobalRiskActionResult(decision, None)

        plan = build_unwind_plan(
            equity_usd=snapshot.portfolio.total_equity_usd,
            positions=snapshot.unwind_positions,
            target_effective_leverage=self.target_effective_leverage,
            emergency=True,
        )
        if not plan.instructions:
            return GlobalRiskActionResult(decision, None)
        unwind = await self.unwind_coordinator.execute(plan)
        return GlobalRiskActionResult(decision, unwind)
