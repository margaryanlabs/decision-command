import unittest
from datetime import datetime, timezone

from veto_intelligence.intelligence_mission_planner import plan_mission
from veto_intelligence.intelligence_officer import IntelligenceMission, MissionPriority
from veto_intelligence.intelligence_options_evidence import options_evidence


class IntelligenceOptionsEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.mission=IntelligenceMission(
            mission_id="00000000-0000-0000-0000-000000000021",
            target="BTC",
            objective="Find hidden risk",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )
        self.plan=plan_mission(self.mission)
        self.now=datetime(2026,8,27,tzinfo=timezone.utc)

    def test_empty_surface_does_not_invent_options_evidence(self):
        self.assertEqual(options_evidence(self.mission,self.plan.hypotheses,{}, {},observed_at=self.now),())

    def test_extreme_risk_reversal_links_to_divergence_hypothesis(self):
        rows=options_evidence(
            self.mission,self.plan.hypotheses,
            {"atm_iv":.62,"iv_term_slope":-.03,"risk_reversal_25d":-.08},
            {"atm_iv":.95,"iv_term_slope":.95,"risk_reversal_25d":.95},
            observed_at=self.now,
        )
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0].family,"options")
        divergence=[h for h in self.plan.hypotheses if "narrative" in h.statement.lower()][0]
        self.assertIn(divergence.hypothesis_id,rows[0].hypothesis_ids)
        self.assertGreater(rows[0].reliability,.9)


if __name__=="__main__": unittest.main()
