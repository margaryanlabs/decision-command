from __future__ import annotations

from dataclasses import dataclass

from .execution_router import ExecutionPlan


@dataclass(slots=True, frozen=True)
class ExecutionAdmissionResult:
    original_state: str
    final_state: str
    changed: bool
    reasons: tuple[str, ...]


def apply_execution_plan_to_admission(decision_state: str, plan: ExecutionPlan) -> ExecutionAdmissionResult:
    """Execution intelligence can only preserve or make a decision more conservative."""
    original=decision_state.upper()
    final=original
    if original=="ENTER":
        if plan.state=="VETO":
            final="VETO"
        elif plan.state=="WAIT":
            final="WAIT"
    return ExecutionAdmissionResult(original,final,final!=original,plan.reasons if final!=original else ())
