from datetime import datetime, timedelta, timezone
import unittest

from veto_intelligence.external_context import ContextObservation, aggregate_external_context


class ExternalContextTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 8, 13, 0, 0, tzinfo=timezone.utc)

    def obs(self, category, value, source, *, age=0, confidence=1.0, reliability=1.0, half_life=3600, source_lineage=None):
        return ContextObservation(
            category=category,
            value=value,
            observed_at=self.now - timedelta(seconds=age),
            source=source,
            confidence=confidence,
            reliability=reliability,
            half_life_seconds=half_life,
            source_lineage=source_lineage,
        )

    def test_single_extreme_directional_source_cannot_dominate_median(self):
        snapshot = aggregate_external_context(
            [
                self.obs("macro", 0.6, "macro-a"),
                self.obs("macro", 0.8, "macro-b"),
                self.obs("macro", 6.0, "broken-source", reliability=0.2),
            ],
            now=self.now,
        )
        self.assertIsNotNone(snapshot.macro_impulse_z)
        self.assertLess(snapshot.macro_impulse_z, 1.0)

    def test_stale_evidence_is_removed_from_coverage(self):
        snapshot = aggregate_external_context(
            [self.obs("positioning", 1.2, "cot", age=20_000, half_life=3600)],
            now=self.now,
        )
        self.assertIsNone(snapshot.institutional_positioning_z)
        self.assertIn("positioning", snapshot.stale_categories)
        self.assertIn("positioning", snapshot.missing_categories)

    def test_event_risk_prefers_strongest_credible_window(self):
        snapshot = aggregate_external_context(
            [
                self.obs("geopolitical_event", 0.35, "news-a", confidence=0.8),
                self.obs("geopolitical_event", 0.91, "news-b", confidence=0.9),
            ],
            now=self.now,
        )
        self.assertGreater(snapshot.geopolitical_event_risk, 0.85)
        self.assertGreater(snapshot.event_confidence, 0.9)

    def test_two_publishers_same_upstream_lineage_do_not_raise_event_confidence(self):
        snapshot = aggregate_external_context(
            [
                self.obs("geopolitical_event", 0.90, "publisher-a", confidence=0.9, source_lineage="wire-x"),
                self.obs("geopolitical_event", 0.92, "publisher-b", confidence=0.9, source_lineage="wire-x"),
            ],
            now=self.now,
        )
        self.assertEqual(snapshot.source_count, 1)
        self.assertEqual(snapshot.sources, ["wire-x"])
        self.assertLess(snapshot.event_confidence, 0.70)

    def test_duplicate_directional_lineage_counts_once(self):
        snapshot = aggregate_external_context(
            [
                self.obs("macro", 1.2, "publisher-a", source_lineage="primary-a"),
                self.obs("macro", 1.1, "publisher-b", source_lineage="primary-a"),
                self.obs("macro", -0.8, "primary-b", source_lineage="primary-b"),
            ],
            now=self.now,
        )
        self.assertEqual(snapshot.source_count, 2)
        self.assertAlmostEqual(snapshot.macro_impulse_z, 0.2, places=2)

    def test_missing_categories_are_explicit_not_neutral_fake_data(self):
        snapshot = aggregate_external_context([], now=self.now)
        self.assertEqual(snapshot.evidence_coverage, 0.0)
        self.assertIsNone(snapshot.macro_impulse_z)
        self.assertIsNone(snapshot.scheduled_event_risk)
        self.assertEqual(len(snapshot.missing_categories), 8)


if __name__ == "__main__":
    unittest.main()
