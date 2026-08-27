from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from .fund_stress import FundStressResult


@dataclass(slots=True, frozen=True)
class StressAllocationInput:
    worst_scenario_id: str | None
    current_worst_loss_pct: float
    remaining_loss_budget_pct: float
    proposed_stress_loss_pct_per_1x_equity: float
    blocked: bool


def derive_stress_allocation_input(
    results: Iterable[FundStressResult],
    *,
    maximum_allowed_loss_pct: float = 10.0,
    proposed_stress_loss_pct_per_1x_equity: float,
) -> StressAllocationInput:
    rows = tuple(results)
    if not rows:
        return StressAllocationInput(None, 0.0, maximum_allowed_loss_pct / 100.0,
                                     max(0.0, proposed_stress_loss_pct_per_1x_equity), False)
    worst = max(rows, key=lambda r: r.loss_pct_equity)
    remaining_pct_points = max(0.0, maximum_allowed_loss_pct - worst.loss_pct_equity)
    blocked = worst.state == "VETO" or remaining_pct_points <= 0.0
    return StressAllocationInput(
        worst_scenario_id=worst.scenario_id,
        current_worst_loss_pct=round(worst.loss_pct_equity, 3),
        remaining_loss_budget_pct=round(remaining_pct_points / 100.0, 6),
        proposed_stress_loss_pct_per_1x_equity=max(0.0, proposed_stress_loss_pct_per_1x_equity),
        blocked=blocked,
    )
