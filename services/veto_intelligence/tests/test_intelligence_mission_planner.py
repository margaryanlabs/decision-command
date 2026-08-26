import unittest

from veto_intelligence.intelligence_mission_planner import plan_mission
from veto_intelligence.intelligence_officer import IntelligenceMission, MissionPriority


class MissionPlannerTests(unittest.TestCase):
    def mission(self, target: str):
        return IntelligenceMission(
            mission_id="00000000-0000-0000-0000-000000000001",
            target=target,
            objective="Find what can invalidate the thesis",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )

    def test_btc_plan_contains_competing_hypotheses(self) -> None:
        plan = plan_mission(self.mission("BTC"))
        self.assertGreaterEqual(len(plan.hypotheses), 5)
        self.assertIn("derivatives", plan.required_families)
        statements = " ".join(row.statement.lower() for row in plan.hypotheses)
        self.assertIn("spot demand", statements)
        self.assertIn("squeeze", statements)

    def test_mstr_plan_contains_dilution_and_refinancing(self) -> None:
        plan = plan_mission(self.mission("MSTR"))
        statements = " ".join(row.statement.lower() for row in plan.hypotheses)
        self.assertIn("dilution", statements)
        self.assertIn("refinancing", statements)
        self.assertIn("filings", plan.required_families)

    def test_ids_are_stable_for_same_mission(self) -> None:
        first = plan_mission(self.mission("BTC"))
        second = plan_mission(self.mission("BTC"))
        self.assertEqual(
            tuple(row.requirement_id for row in first.requirements),
            tuple(row.requirement_id for row in second.requirements),
        )
        self.assertEqual(
            tuple(row.hypothesis_id for row in first.hypotheses),
            tuple(row.hypothesis_id for row in second.hypotheses),
        )

    def test_unknown_target_fails_instead_of_guessing(self) -> None:
        with self.assertRaises(ValueError):
            plan_mission(self.mission("UNKNOWNCO"))


if __name__ == "__main__":
    unittest.main()
