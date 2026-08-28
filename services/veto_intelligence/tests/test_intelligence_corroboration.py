import unittest
from datetime import datetime, timezone

from veto_intelligence.intelligence_corroborated_assessment import (
    assess_mission_corroborated,
    score_hypothesis_corroborated,
)
from veto_intelligence.intelligence_corroboration import lineage_key, source_independence_report
from veto_intelligence.intelligence_officer import (
    DecisionImpact,
    Evidence,
    Hypothesis,
    HypothesisStatus,
    IntelligenceMission,
    MissionPriority,
)


class IntelligenceCorroborationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 28, 0, 0, tzinfo=timezone.utc)
        self.mission = IntelligenceMission(
            mission_id="mission-source-lineage",
            target="BTC",
            objective="Detect hidden risk without counting syndicated reports twice",
            horizon="24h",
            priority=MissionPriority.CAPITAL_PRESERVATION,
        )
        self.hypothesis = Hypothesis(
            hypothesis_id="h-risk",
            mission_id=self.mission.mission_id,
            statement="A material risk regime is building",
            expected_if_true=("risk_building",),
            prior=0.5,
        )

    def evidence(
        self,
        evidence_id: str,
        *,
        source: str,
        family: str = "macro",
        origin: str,
        support: bool = True,
    ) -> Evidence:
        return Evidence(
            evidence_id=evidence_id,
            mission_id=self.mission.mission_id,
            family=family,
            claim=evidence_id,
            source=source,
            observed_at=self.now,
            polarity=0.9,
            confidence=0.9,
            reliability=0.9,
            half_life_seconds=3600,
            hypothesis_ids=(self.hypothesis.hypothesis_id,) if support else (),
            contradicts_hypothesis_ids=() if support else (self.hypothesis.hypothesis_id,),
            provenance=f"context;origin={origin}",
        )

    def test_syndicated_copies_do_not_outvote_independent_counter_source(self) -> None:
        rows = [
            self.evidence(f"wire-copy-{i}", source=f"publisher-{i}", origin="agency-wire")
            for i in range(8)
        ]
        rows.append(
            self.evidence("counter", source="primary-counter", origin="primary-counter", support=False)
        )
        result = score_hypothesis_corroborated(self.hypothesis, rows, now=self.now)
        self.assertEqual(result.status, HypothesisStatus.UNRESOLVED)
        self.assertAlmostEqual(result.posterior_score, 0.5, places=3)
        self.assertEqual(len(result.supporting_evidence), 8)
        self.assertEqual(len(result.contradicting_evidence), 1)

    def test_lineage_parser_collapses_different_publishers_with_same_origin(self) -> None:
        first = self.evidence("a", source="publisher-a", origin="wire-x")
        second = self.evidence("b", source="publisher-b", origin="wire-x")
        self.assertEqual(lineage_key(first), "wire-x")
        self.assertEqual(lineage_key(second), "wire-x")
        report = source_independence_report([first, second], now=self.now)
        self.assertEqual(report.nominal_channels, 2)
        self.assertEqual(report.independent_lineages, 1)
        self.assertEqual(report.status, "SINGLE_LINEAGE")
        self.assertEqual(report.independence_score, 0.5)

    def test_diverse_primary_origins_are_counted_as_independent(self) -> None:
        families = ("spot", "derivatives", "macro", "options")
        rows = [
            self.evidence(
                f"e-{family}", source=f"provider-{family}", family=family, origin=f"primary-{family}"
            )
            for family in families
        ]
        report = source_independence_report(rows, now=self.now)
        self.assertEqual(report.nominal_channels, 4)
        self.assertEqual(report.independent_lineages, 4)
        self.assertEqual(report.status, "DIVERSE")
        self.assertEqual(report.independence_score, 1.0)

    def test_severe_source_concentration_fails_closed_even_with_family_coverage(self) -> None:
        families = ("spot", "derivatives", "macro", "options")
        rows = [
            self.evidence(
                f"syndicated-{family}",
                source=f"publisher-{family}",
                family=family,
                origin="single-upstream-wire",
            )
            for family in families
        ]
        assessment, report = assess_mission_corroborated(
            self.mission,
            [self.hypothesis],
            rows,
            required_families=families,
            now=self.now,
        )
        self.assertEqual(assessment.overall_coverage, 1.0)
        self.assertEqual(report.independent_lineages, 1)
        self.assertEqual(report.independence_score, 0.25)
        self.assertTrue(assessment.fail_closed)
        self.assertEqual(assessment.decision_impact, DecisionImpact.WAIT)
        self.assertIn("source_independence:single_lineage", assessment.key_unknowns)
        self.assertTrue(any(lead.title == "Source-lineage concentration" for lead in assessment.leads))


if __name__ == "__main__":
    unittest.main()
