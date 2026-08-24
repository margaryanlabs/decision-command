import unittest
from decimal import Decimal

from veto_intelligence.decision_thesis_lifecycle import ThesisAction, ThesisAssessment, ThesisState
from veto_intelligence.position_manager import PositionDirective
from veto_intelligence.thesis_position_bridge import thesis_position_directive


class ThesisPositionBridgeTests(unittest.TestCase):
    def _assessment(self, state, action):
        return ThesisAssessment(
            thesis_id="th-1",
            state=state,
            action=action,
            failure_score=Decimal("0.30"),
            failed_conditions=(),
            reason_codes=(),
        )

    def test_intact_holds(self):
        result = thesis_position_directive(self._assessment(ThesisState.INTACT, ThesisAction.HOLD))
        self.assertEqual(result.directive, PositionDirective.HOLD)
        self.assertEqual(result.risk_multiplier, 1.0)

    def test_weakening_reduces(self):
        result = thesis_position_directive(self._assessment(ThesisState.WEAKENING, ThesisAction.REDUCE))
        self.assertEqual(result.directive, PositionDirective.REDUCE)
        self.assertEqual(result.risk_multiplier, 0.5)

    def test_invalidated_exits(self):
        result = thesis_position_directive(self._assessment(ThesisState.INVALIDATED, ThesisAction.EXIT))
        self.assertEqual(result.directive, PositionDirective.EXIT)
        self.assertEqual(result.risk_multiplier, 0.0)


if __name__ == "__main__":
    unittest.main()
