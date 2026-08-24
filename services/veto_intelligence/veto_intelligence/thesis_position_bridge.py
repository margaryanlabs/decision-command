from __future__ import annotations

from dataclasses import dataclass

from .decision_thesis_lifecycle import ThesisAction, ThesisAssessment, ThesisState
from .position_manager import PositionDirective


@dataclass(frozen=True)
class ThesisPositionDirective:
    directive: PositionDirective
    risk_multiplier: float
    reason: str


def thesis_position_directive(assessment: ThesisAssessment) -> ThesisPositionDirective:
    if assessment.state is ThesisState.INVALIDATED or assessment.action is ThesisAction.EXIT:
        return ThesisPositionDirective(PositionDirective.EXIT, 0.0, "THESIS_INVALIDATED")
    if assessment.state is ThesisState.WEAKENING or assessment.action is ThesisAction.REDUCE:
        return ThesisPositionDirective(PositionDirective.REDUCE, 0.5, "THESIS_WEAKENING")
    return ThesisPositionDirective(PositionDirective.HOLD, 1.0, "THESIS_INTACT")
