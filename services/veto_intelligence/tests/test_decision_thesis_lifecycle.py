import unittest
from decimal import Decimal

from veto_intelligence.decision_thesis_lifecycle import (
    ThesisAction,
    ThesisCondition,
    ThesisDefinition,
    ThesisObservation,
    ThesisState,
    assess_thesis,
)


class DecisionThesisLifecycleTests(unittest.TestCase):
    def _thesis(self):
        return ThesisDefinition(
            thesis_id="th-1",
            decision_id="dec-1",
            conditions=(
                ThesisCondition("trend_support", Decimal("0.40")),
                ThesisCondition("liquidity_ok", Decimal("0.30"), hard_invalidation=True),
                ThesisCondition("event_risk_clear", Decimal("0.30")),
            ),
        )

    def test_intact_holds_position(self):
        result = assess_thesis(self._thesis(), (
            ThesisObservation("trend_support", True),
            ThesisObservation("liquidity_ok", True),
            ThesisObservation("event_risk_clear", True),
        ))
        self.assertEqual(result.state, ThesisState.INTACT)
        self.assertEqual(result.action, ThesisAction.HOLD)

    def test_weighted_failure_can_reduce(self):
        result = assess_thesis(self._thesis(), (
            ThesisObservation("trend_support", False, Decimal("0.75")),
            ThesisObservation("liquidity_ok", True),
            ThesisObservation("event_risk_clear", True),
        ))
        self.assertEqual(result.state, ThesisState.WEAKENING)
        self.assertEqual(result.action, ThesisAction.REDUCE)

    def test_hard_invalidation_exits(self):
        result = assess_thesis(self._thesis(), (
            ThesisObservation("trend_support", True),
            ThesisObservation("liquidity_ok", False, Decimal("0.80")),
            ThesisObservation("event_risk_clear", True),
        ))
        self.assertEqual(result.state, ThesisState.INVALIDATED)
        self.assertEqual(result.action, ThesisAction.EXIT)
        self.assertIn("HARD_INVALIDATION", result.reason_codes)

    def test_missing_hard_condition_fails_closed(self):
        result = assess_thesis(self._thesis(), (
            ThesisObservation("trend_support", True),
            ThesisObservation("event_risk_clear", True),
        ))
        self.assertEqual(result.state, ThesisState.INVALIDATED)
        self.assertEqual(result.action, ThesisAction.EXIT)

    def test_unknown_observation_rejected(self):
        with self.assertRaises(ValueError):
            assess_thesis(self._thesis(), (ThesisObservation("unknown", True),))


if __name__ == "__main__":
    unittest.main()
