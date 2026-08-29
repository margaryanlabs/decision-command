from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.db import VetoStore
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


class _FakeConnection:
    def __init__(self, statuses: list[str]) -> None:
        self.statuses = list(statuses)
        self.calls = 0

    async def execute(self, *_args) -> str:
        self.calls += 1
        if not self.statuses:
            raise AssertionError("unexpected regime projection write")
        return self.statuses.pop(0)


class _Acquire:
    def __init__(self, connection: _FakeConnection) -> None:
        self.connection = connection

    async def __aenter__(self) -> _FakeConnection:
        return self.connection

    async def __aexit__(self, exc_type, exc, tb) -> None:
        return None


class _FakePool:
    def __init__(self, connection: _FakeConnection) -> None:
        self.connection = connection

    def acquire(self) -> _Acquire:
        return _Acquire(self.connection)


class RegimeProjectionWriterTests(unittest.IsolatedAsyncioTestCase):
    def _snapshots(self, observed_at: datetime, primary: str) -> tuple[FeatureSnapshot, RegimeSnapshot]:
        features = FeatureSnapshot(
            instrument_id="BTC-PERP",
            observed_at=observed_at,
            features={},
            schema_version="feature-store-v1",
            quality=90.0,
        )
        regime = RegimeSnapshot(
            primary=primary,
            probabilities={primary: 80.0},
            evidence={primary: 1.0},
            confidence=80.0,
            observed_at=observed_at,
            model_version="regime-prob-v1",
        )
        return features, regime

    async def test_older_observation_never_reaches_db_after_newer_projection(self) -> None:
        connection = _FakeConnection(["INSERT 0 1"])
        store = VetoStore("postgresql://test")
        store.pool = _FakePool(connection)  # type: ignore[assignment]
        newer_at = datetime(2026, 8, 29, 7, 0, 10, tzinfo=timezone.utc)
        older_at = newer_at - timedelta(seconds=10)
        newer_features, newer_regime = self._snapshots(newer_at, "TREND")
        older_features, older_regime = self._snapshots(older_at, "STRESS")

        await store._write_regime_projection(newer_features, newer_regime, "feature:newer")
        await store._write_regime_projection(older_features, older_regime, "feature:older")

        self.assertEqual(connection.calls, 1)
        self.assertEqual(store._regime_projection_last["BTC-PERP"], newer_at)
        self.assertEqual(store._regime_projection_primary["BTC-PERP"], "TREND")

    async def test_db_rejected_stale_upsert_does_not_seed_process_state(self) -> None:
        connection = _FakeConnection(["INSERT 0 0"])
        store = VetoStore("postgresql://test")
        store.pool = _FakePool(connection)  # type: ignore[assignment]
        observed_at = datetime(2026, 8, 29, 7, 0, tzinfo=timezone.utc)
        features, regime = self._snapshots(observed_at, "STRESS")

        await store._write_regime_projection(features, regime, "feature:stale-after-restart")

        self.assertEqual(connection.calls, 1)
        self.assertNotIn("BTC-PERP", store._regime_projection_last)
        self.assertNotIn("BTC-PERP", store._regime_projection_primary)


if __name__ == "__main__":
    unittest.main()
