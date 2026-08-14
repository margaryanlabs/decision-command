from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Iterable


@dataclass(frozen=True)
class ShadowUnwindStep:
    step_index: int
    symbol: str
    planned_reduction_usd: Decimal
    status: str


@dataclass(frozen=True)
class ShadowResumeDecision:
    action: str
    next_step_index: int | None
    reason: str


def decide_shadow_resume(steps: Iterable[ShadowUnwindStep]) -> ShadowResumeDecision:
    ordered = sorted(tuple(steps), key=lambda s: s.step_index)
    for step in ordered:
        if step.status in {"UNKNOWN", "FAILED"}:
            return ShadowResumeDecision("HALT", None, f"Shadow unwind step {step.step_index} is {step.status}.")
        if step.status in {"PLANNED", "EXECUTING"}:
            return ShadowResumeDecision("RESUME", step.step_index, "Resume from first unfinished shadow unwind step.")
    return ShadowResumeDecision("COMPLETE", None, "All shadow unwind steps are terminal.")
