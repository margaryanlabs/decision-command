import unittest
from datetime import datetime, timezone

from veto_intelligence.intelligence_collection_tasking import build_collection_tasks
from veto_intelligence.intelligence_officer import Evidence, IntelligenceRequirement


class IntelligenceCollectionTaskingTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now=datetime(2026,8,28,0,0,tzinfo=timezone.utc)
        self.mission_id="mission-tasking"

    def requirement(self, requirement_id: str, family: str, materiality: float=1.0) -> IntelligenceRequirement:
        return IntelligenceRequirement(
            requirement_id=requirement_id,
            mission_id=self.mission_id,
            question=f"Collect {family} evidence",
            evidence_families=(family,),
            materiality=materiality,
        )

    def evidence(self, evidence_id: str, family: str, source: str, origin: str) -> Evidence:
        return Evidence(
            evidence_id=evidence_id,
            mission_id=self.mission_id,
            family=family,
            claim=evidence_id,
            source=source,
            observed_at=self.now,
            polarity=0.6,
            confidence=0.9,
            reliability=0.9,
            half_life_seconds=3600,
            provenance=f"collector;origin={origin}",
        )

    def test_missing_collector_is_blocked_not_negative_evidence(self) -> None:
        tasks=build_collection_tasks(
            self.mission_id,
            [self.requirement("req-onchain","onchain",0.85)],
            [],
            supported_families=set(),
            now=self.now,
        )
        self.assertEqual(len(tasks),1)
        self.assertEqual(tasks[0].state,"BLOCKED")
        self.assertEqual(tasks[0].task_kind,"UNBLOCK_SOURCE")
        self.assertGreater(tasks[0].priority,0.7)

    def test_context_family_requests_independent_corroboration(self) -> None:
        tasks=build_collection_tasks(
            self.mission_id,
            [self.requirement("req-events","events",0.95)],
            [self.evidence("a","events","publisher-a","wire-x")],
            supported_families={"events"},
            now=self.now,
        )
        self.assertEqual(tasks[0].task_kind,"CORROBORATE")
        self.assertEqual(tasks[0].state,"OPEN")
        self.assertEqual(tasks[0].desired_independent_lineages,2)
        self.assertEqual(tasks[0].current_independent_lineages,1)

    def test_two_independent_context_lineages_satisfy_collection_target(self) -> None:
        tasks=build_collection_tasks(
            self.mission_id,
            [self.requirement("req-macro","macro",1.0)],
            [
                self.evidence("a","macro","publisher-a","primary-a"),
                self.evidence("b","macro","publisher-b","primary-b"),
            ],
            supported_families={"macro"},
            now=self.now,
        )
        self.assertEqual(tasks[0].task_kind,"MONITOR")
        self.assertEqual(tasks[0].state,"SATISFIED")
        self.assertEqual(tasks[0].current_independent_lineages,2)

    def test_authoritative_market_sensor_needs_one_lineage(self) -> None:
        tasks=build_collection_tasks(
            self.mission_id,
            [self.requirement("req-spot","spot",1.0)],
            [self.evidence("a","spot","veto-feature-store","veto-feature-store:spot")],
            supported_families={"spot"},
            now=self.now,
        )
        self.assertEqual(tasks[0].desired_independent_lineages,1)
        self.assertEqual(tasks[0].state,"SATISFIED")


if __name__=="__main__":
    unittest.main()
