import unittest
from datetime import datetime, timezone

from veto_intelligence.external_context import ContextObservation
from veto_intelligence.intelligence_corroboration import lineage_key
from veto_intelligence.intelligence_external_evidence import evidence_from_external_context_lineage
from veto_intelligence.intelligence_officer import Hypothesis, IntelligenceMission, MissionPriority


class IntelligenceExternalEvidenceTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 28, 0, 0, tzinfo=timezone.utc)
        self.mission = IntelligenceMission(
            mission_id="mission-external-lineage",
            target="BTC",
            objective="Track independent macro corroboration",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )
        self.hypothesis = Hypothesis(
            hypothesis_id="h-macro",
            mission_id=self.mission.mission_id,
            statement="Macro impulse is material",
            expected_if_true=("macro_cross_asset_impulse",),
        )

    def test_declared_upstream_lineage_is_embedded_in_evidence_provenance(self) -> None:
        observations = [
            ContextObservation(
                category="macro",
                value=1.2,
                observed_at=self.now,
                source="publisher-a",
                source_lineage="primary-wire-x",
            ),
            ContextObservation(
                category="macro",
                value=1.1,
                observed_at=self.now,
                source="publisher-b",
                source_lineage="primary-wire-x",
            ),
        ]
        evidence = evidence_from_external_context_lineage(
            self.mission,
            [self.hypothesis],
            observations,
        )
        self.assertEqual(len(evidence), 2)
        self.assertTrue(all("origin=primary-wire-x" in (row.provenance or "") for row in evidence))
        self.assertEqual({lineage_key(row) for row in evidence}, {"primary-wire-x"})

    def test_ambiguous_source_lineage_is_not_guessed(self) -> None:
        observations = [
            ContextObservation(
                category="macro",
                value=1.2,
                observed_at=self.now,
                source="gateway",
                source_lineage="origin-a",
            ),
            ContextObservation(
                category="macro",
                value=1.1,
                observed_at=self.now,
                source="gateway",
                source_lineage="origin-b",
            ),
        ]
        evidence = evidence_from_external_context_lineage(
            self.mission,
            [self.hypothesis],
            observations,
        )
        self.assertEqual(len(evidence), 2)
        self.assertTrue(all("origin=" not in (row.provenance or "") for row in evidence))


if __name__ == "__main__":
    unittest.main()
