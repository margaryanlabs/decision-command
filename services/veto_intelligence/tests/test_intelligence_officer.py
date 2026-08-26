import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.intelligence_officer import (
    DecisionImpact,
    EarlyWarningState,
    Evidence,
    Hypothesis,
    HypothesisStatus,
    IntelligenceMission,
    MissionPriority,
    assess_mission,
    classify_early_warning,
    detect_narrative_divergence,
    score_hypothesis,
)


class IntelligenceOfficerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 27, 0, 0, tzinfo=timezone.utc)
        self.mission = IntelligenceMission(
            mission_id="mission-btc-1",
            target="BTC",
            objective="Find a regime change the market may be underpricing",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )
        self.hypothesis = Hypothesis(
            hypothesis_id="h-spot-demand",
            mission_id=self.mission.mission_id,
            statement="The move is led by durable spot demand",
            expected_if_true=("spot_cvd_positive", "funding_not_overheated", "exchange_balances_down"),
        )

    def evidence(self, evidence_id: str, family: str, *, support: bool = True, age: int = 0):
        return Evidence(
            evidence_id=evidence_id,
            mission_id=self.mission.mission_id,
            family=family,
            claim=evidence_id,
            source="test-source",
            observed_at=self.now - timedelta(seconds=age),
            polarity=0.8,
            confidence=0.9,
            reliability=0.9,
            half_life_seconds=3600,
            hypothesis_ids=(self.hypothesis.hypothesis_id,) if support else (),
            contradicts_hypothesis_ids=() if support else (self.hypothesis.hypothesis_id,),
        )

    def test_independent_support_can_support_hypothesis(self) -> None:
        rows = [
            self.evidence("spot", "spot"),
            self.evidence("derivatives", "derivatives"),
            self.evidence("macro", "macro"),
            self.evidence("flow", "flow"),
        ]
        result = score_hypothesis(self.hypothesis, rows, now=self.now)
        self.assertEqual(result.status, HypothesisStatus.SUPPORTED)
        self.assertGreater(result.posterior_score, 0.68)
        self.assertEqual(result.evidence_coverage, 1.0)

    def test_contradictory_evidence_keeps_case_contested(self) -> None:
        rows = [
            self.evidence("spot", "spot"),
            self.evidence("macro", "macro"),
            self.evidence("flow", "flow"),
            self.evidence("options-warning", "options", support=False),
        ]
        result = score_hypothesis(self.hypothesis, rows, now=self.now)
        self.assertIn(result.status, {HypothesisStatus.CONTESTED, HypothesisStatus.UNRESOLVED})
        self.assertTrue(result.contradicting_evidence)

    def test_stale_evidence_does_not_fake_coverage(self) -> None:
        rows = [self.evidence("old-spot", "spot", age=30_000)]
        assessment = assess_mission(
            self.mission,
            [self.hypothesis],
            rows,
            required_families=("spot", "derivatives", "macro", "options"),
            now=self.now,
        )
        self.assertTrue(assessment.fail_closed)
        self.assertEqual(assessment.decision_impact, DecisionImpact.WAIT)
        self.assertLess(assessment.overall_coverage, 0.70)

    def test_missing_families_fail_closed(self) -> None:
        rows = [self.evidence("spot", "spot")]
        assessment = assess_mission(
            self.mission,
            [self.hypothesis],
            rows,
            required_families=("spot", "derivatives", "macro", "options"),
            now=self.now,
        )
        self.assertTrue(assessment.fail_closed)
        self.assertEqual(assessment.decision_impact, DecisionImpact.WAIT)
        self.assertIn("missing:macro", assessment.key_unknowns)

    def test_pre_crisis_state_can_veto_when_coverage_is_sufficient(self) -> None:
        rows = [
            self.evidence("spot", "spot"),
            self.evidence("derivatives", "derivatives"),
            self.evidence("macro", "macro"),
            self.evidence("options", "options"),
        ]
        assessment = assess_mission(
            self.mission,
            [self.hypothesis],
            rows,
            required_families=("spot", "derivatives", "macro", "options"),
            anomaly_score=0.8,
            pressure_score=0.9,
            now=self.now,
        )
        self.assertFalse(assessment.fail_closed)
        self.assertEqual(assessment.warning_state, EarlyWarningState.PRE_CRISIS)
        self.assertEqual(assessment.decision_impact, DecisionImpact.VETO)

    def test_narrative_divergence_is_neutral_about_intent(self) -> None:
        self.assertEqual(detect_narrative_divergence(stated_signal=0.3, revealed_signal=0.1), 0.0)
        self.assertGreater(detect_narrative_divergence(stated_signal=0.9, revealed_signal=-0.8), 0.7)

    def test_early_warning_state_machine(self) -> None:
        self.assertEqual(
            classify_early_warning(anomaly_score=0.75, pressure_score=0.70, event_score=0.1),
            EarlyWarningState.BUILDING_PRESSURE,
        )
        self.assertEqual(
            classify_early_warning(anomaly_score=0.8, pressure_score=0.9, event_score=0.1),
            EarlyWarningState.PRE_CRISIS,
        )
        self.assertEqual(
            classify_early_warning(anomaly_score=0.4, pressure_score=0.4, event_score=0.9),
            EarlyWarningState.EVENT,
        )


if __name__ == "__main__":
    unittest.main()
