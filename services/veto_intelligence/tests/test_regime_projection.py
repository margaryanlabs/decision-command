from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.feature_store import FeatureSnapshot
from veto_intelligence.regime import RegimeSnapshot
from veto_intelligence.regime_projection import (
    REGIME_PROJECTION_VERSION,
    build_regime_projection,
)


class RegimeProjectionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.observed_at = datetime(2026, 8, 29, 7, 0, tzinfo=timezone.utc)
        self.features = FeatureSnapshot(
            instrument_id="BTC-PERP",
            observed_at=self.observed_at,
            features={},
            schema_version="feature-store-v1",
            quality=87.5,
        )
        self.regime = RegimeSnapshot(
            primary="STRESS",
            probabilities={"STRESS": 81.0, "TREND": 22.0},
            evidence={"STRESS": 1.4, "TREND": 0.2},
            confidence=76.0,
            observed_at=self.observed_at,
            model_version="regime-prob-v1",
        )

    def test_preserves_exact_operational_identity_and_lineage(self) -> None:
        projection = build_regime_projection(
            self.features,
            self.regime,
            "feature-snapshot:BTC-PERP:2026-08-29T07:00:00Z",
        )

        self.assertEqual(projection.instrument_id, "BTC-PERP")
        self.assertEqual(projection.observed_at, self.observed_at)
        self.assertEqual(projection.primary_regime, "STRESS")
        self.assertEqual(projection.confidence, 76.0)
        self.assertEqual(projection.data_quality_score, 87.5)
        self.assertEqual(projection.regime_model_version, "regime-prob-v1")
        self.assertEqual(projection.feature_schema_version, "feature-store-v1")
        self.assertEqual(projection.projection_version, REGIME_PROJECTION_VERSION)

    def test_projects_supplied_regime_without_reclassification(self) -> None:
        supplied = RegimeSnapshot(
            primary="CUSTOM_AUDIT_REGIME",
            probabilities={"CUSTOM_AUDIT_REGIME": 51.0, "TREND": 49.0},
            evidence={"CUSTOM_AUDIT_REGIME": 0.01},
            confidence=50.5,
            observed_at=self.observed_at,
            model_version="regime-prob-v1",
        )

        projection = build_regime_projection(self.features, supplied, "feature-snapshot:1")

        self.assertEqual(projection.primary_regime, "CUSTOM_AUDIT_REGIME")
        self.assertEqual(
            projection.probabilities,
            {"CUSTOM_AUDIT_REGIME": 51.0, "TREND": 49.0},
        )

    def test_rejects_feature_and_regime_timestamp_mismatch(self) -> None:
        mismatched = RegimeSnapshot(
            primary=self.regime.primary,
            probabilities=self.regime.probabilities,
            evidence=self.regime.evidence,
            confidence=self.regime.confidence,
            observed_at=self.observed_at + timedelta(seconds=1),
            model_version=self.regime.model_version,
        )

        with self.assertRaisesRegex(ValueError, "timestamps must match"):
            build_regime_projection(self.features, mismatched, "feature-snapshot:1")

    def test_rejects_invalid_probability_and_missing_lineage(self) -> None:
        invalid = RegimeSnapshot(
            primary="STRESS",
            probabilities={"STRESS": 101.0},
            evidence={},
            confidence=80.0,
            observed_at=self.observed_at,
            model_version="regime-prob-v1",
        )

        with self.assertRaisesRegex(ValueError, "outside 0..100"):
            build_regime_projection(self.features, invalid, "feature-snapshot:1")
        with self.assertRaisesRegex(ValueError, "source_feature_snapshot is required"):
            build_regime_projection(self.features, self.regime, "   ")


if __name__ == "__main__":
    unittest.main()
