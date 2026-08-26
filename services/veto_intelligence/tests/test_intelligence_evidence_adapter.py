import unittest
from datetime import datetime, timezone

from veto_intelligence.external_context import ContextObservation
from veto_intelligence.intelligence_evidence_adapter import (
    evidence_from_external_context,
    evidence_from_market_features,
)
from veto_intelligence.intelligence_mission_planner import plan_mission
from veto_intelligence.intelligence_officer import IntelligenceMission, MissionPriority


class IntelligenceEvidenceAdapterTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now=datetime(2026,8,27,0,0,tzinfo=timezone.utc)
        self.mission=IntelligenceMission(
            mission_id="00000000-0000-0000-0000-000000000011",
            target="BTC",
            objective="Find what can invalidate the trade",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )
        self.plan=plan_mission(self.mission)

    def test_derivatives_stress_links_to_squeeze_hypothesis(self):
        rows=evidence_from_market_features(
            self.mission,
            self.plan.hypotheses,
            {"funding_z":2.8,"oi_shock_z":2.0,"liquidation_pressure_z":1.8},
            observed_at=self.now,
        )
        derivative=[row for row in rows if row.family=="derivatives"]
        self.assertEqual(len(derivative),1)
        squeeze=[row for row in self.plan.hypotheses if "derivatives squeeze" in row.statement][0]
        self.assertIn(squeeze.hypothesis_id,derivative[0].hypothesis_ids)
        self.assertGreater(derivative[0].polarity,0)

    def test_missing_features_do_not_create_fake_evidence(self):
        rows=evidence_from_market_features(self.mission,self.plan.hypotheses,{},observed_at=self.now)
        self.assertEqual(rows,())

    def test_macro_context_becomes_macro_evidence(self):
        rows=evidence_from_external_context(
            self.mission,
            self.plan.hypotheses,
            [ContextObservation("macro",1.4,self.now,"fred",confidence=.9,reliability=.95,half_life_seconds=3600)],
        )
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0].family,"macro")
        self.assertTrue(rows[0].hypothesis_ids)

    def test_event_severity_keeps_nonzero_evidentiary_strength(self):
        rows=evidence_from_external_context(
            self.mission,
            self.plan.hypotheses,
            [ContextObservation("scheduled_event",.8,self.now,"calendar",confidence=.9,reliability=.9,half_life_seconds=3600)],
        )
        self.assertEqual(rows[0].family,"events")
        self.assertGreater(rows[0].polarity,0)


if __name__=="__main__": unittest.main()
