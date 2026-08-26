import unittest
from datetime import datetime, timezone

from veto_intelligence.intelligence_bridge import decision_constraint_from_assessment
from veto_intelligence.intelligence_officer import (
    DecisionImpact,
    EarlyWarningState,
    IntelligenceAssessment,
)


class IntelligenceBridgeTests(unittest.TestCase):
    def assessment(self, *, impact=DecisionImpact.NONE, fail_closed=False, coverage=0.9, confidence=0.8):
        return IntelligenceAssessment(
            mission_id="m1",
            generated_at=datetime(2026, 8, 27, tzinfo=timezone.utc),
            hypothesis_assessments=(),
            overall_coverage=coverage,
            confidence=confidence,
            warning_state=EarlyWarningState.NORMAL if impact is not DecisionImpact.VETO else EarlyWarningState.EVENT,
            critical_findings=(),
            key_unknowns=(),
            leads=(),
            red_team_case=None,
            decision_impact=impact,
            fail_closed=fail_closed,
        )

    def test_missing_assessment_forces_wait(self) -> None:
        result = decision_constraint_from_assessment(None)
        self.assertTrue(result.force_wait)
        self.assertFalse(result.hard_veto)
        self.assertEqual(result.confidence_multiplier, 0.0)

    def test_low_coverage_cannot_increase_confidence(self) -> None:
        result = decision_constraint_from_assessment(self.assessment(coverage=0.62, confidence=0.95))
        self.assertLessEqual(result.confidence_multiplier, 0.62)

    def test_fail_closed_caps_confidence_and_waits(self) -> None:
        result = decision_constraint_from_assessment(self.assessment(fail_closed=True, coverage=0.4, confidence=0.9))
        self.assertTrue(result.force_wait)
        self.assertLessEqual(result.confidence_multiplier, 0.5)
        self.assertIn("FINANCIAL_INTELLIGENCE_INCOMPLETE", result.reasons)

    def test_event_veto_is_hard_veto(self) -> None:
        result = decision_constraint_from_assessment(self.assessment(impact=DecisionImpact.VETO))
        self.assertTrue(result.hard_veto)
        self.assertIn("FINANCIAL_INTELLIGENCE_EVENT", result.reasons)

    def test_fio_never_creates_enter_authority(self) -> None:
        result = decision_constraint_from_assessment(self.assessment(impact=DecisionImpact.NONE, coverage=1.0, confidence=1.0))
        self.assertFalse(result.hard_veto)
        self.assertFalse(result.force_wait)
        self.assertEqual(result.confidence_multiplier, 1.0)


if __name__ == "__main__":
    unittest.main()
