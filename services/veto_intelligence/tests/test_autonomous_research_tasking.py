import unittest
from datetime import datetime, timezone

from veto_intelligence.autonomous_research import ResearchRequirement, ResearchState, plan_research_cycle
from veto_intelligence.intelligence_collection_tasking import (
    build_collection_tasks,
    merge_autonomous_research_tasks,
)
from veto_intelligence.intelligence_officer import Evidence, IntelligenceRequirement


class AutonomousResearchTaskingTests(unittest.TestCase):
    def requirement(self):
        return IntelligenceRequirement(
            requirement_id="11111111-1111-1111-1111-111111111111",
            mission_id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
            question="Is material event risk independently corroborated?",
            evidence_families=("events",),
            materiality=0.95,
        )

    def evidence(self):
        return Evidence(
            evidence_id="evt-1",
            mission_id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
            family="events",
            claim="Material event risk observed",
            source="publisher-a",
            observed_at=datetime.now(timezone.utc),
            polarity=0.8,
            confidence=0.9,
            reliability=0.9,
            half_life_seconds=3600,
            provenance="source_lineage=wire-a",
        )

    def test_higher_order_research_uses_same_ledger_without_duplicate_collection_actions(self):
        mission_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        base = build_collection_tasks(
            mission_id,
            (self.requirement(),),
            (self.evidence(),),
            supported_families={"events"},
        )
        self.assertEqual(len(base), 1)
        self.assertEqual(base[0].task_kind, "CORROBORATE")

        research = plan_research_cycle(
            (
                ResearchRequirement(
                    self.requirement().requirement_id,
                    "events",
                    "OPEN",
                    1,
                    1,
                    2,
                ),
            ),
            ResearchState("WATCH", 0.52, 0.48, 0.65, 2, 0, 0.48),
        )
        merged = merge_autonomous_research_tasks(mission_id, base, research)
        kinds = [task.task_kind for task in merged]
        self.assertEqual(kinds.count("CORROBORATE"), 1)
        self.assertIn("RESOLVE_CONTRADICTION", kinds)
        self.assertIn("RED_TEAM", kinds)
        self.assertIn("SOURCE_DIVERSIFICATION", kinds)

    def test_mission_level_research_task_is_deterministic_and_has_no_trade_authority(self):
        mission_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        research = plan_research_cycle(
            (),
            ResearchState("WATCH", 0.51, 0.49, 0.72, 1, 1, 0.40),
        )
        first = merge_autonomous_research_tasks(mission_id, (), research)
        second = merge_autonomous_research_tasks(mission_id, (), research)
        self.assertEqual(
            [(row.task_key, row.task_kind) for row in first],
            [(row.task_key, row.task_kind) for row in second],
        )
        higher_order = [row for row in first if row.task_origin == "AUTONOMOUS_RESEARCH"]
        self.assertTrue(higher_order)
        self.assertTrue(any(row.requirement_id is None for row in higher_order))
        for row in higher_order:
            self.assertEqual(row.details.get("no_trade_authority"), True)
            self.assertIsNotNone(row.stop_condition)
            self.assertIsNotNone(row.research_version)

    def test_blocked_source_stays_base_collection_task_not_duplicate_research_task(self):
        mission_id = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
        requirement = IntelligenceRequirement(
            requirement_id="22222222-2222-2222-2222-222222222222",
            mission_id=mission_id,
            question="What do verified on-chain flows show?",
            evidence_families=("onchain",),
            materiality=1.0,
        )
        base = build_collection_tasks(
            mission_id,
            (requirement,),
            (),
            supported_families=set(),
        )
        research = plan_research_cycle(
            (ResearchRequirement(requirement.requirement_id, "onchain", "BLOCKED", 0, 0, 2),),
            ResearchState("NORMAL", 0.7, 0.2, 0.1, 0, 0, 0.8),
        )
        merged = merge_autonomous_research_tasks(mission_id, base, research)
        self.assertEqual([row.task_kind for row in merged].count("UNBLOCK_SOURCE"), 1)
        unblock = next(row for row in merged if row.task_kind == "UNBLOCK_SOURCE")
        self.assertEqual(unblock.task_origin, "COLLECTION")
        self.assertEqual(unblock.state, "BLOCKED")


if __name__ == "__main__":
    unittest.main()
