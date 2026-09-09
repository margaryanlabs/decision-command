from __future__ import annotations

import unittest
import uuid
from datetime import datetime, timedelta, timezone

from veto_intelligence.reservoir_memory_publisher import (
    MINIMUM_PERIODS,
    MINIMUM_SAMPLE,
    RESERVOIR_SIMILARITY_VERSION,
    _load_reservoir_history,
    build_reservoir_similarity,
)
from veto_intelligence.signal_memory_publisher import FACTOR_KEYS, SignalState


NOW = datetime(2026, 9, 9, 18, 30, tzinfo=timezone.utc)
FACTORS = {key: value for key, value in zip(FACTOR_KEYS, (40.0, 15.0, 5.0, 20.0, 8.0, 2.0))}


def _current() -> SignalState:
    return SignalState(
        source_id=str(uuid.uuid4()),
        symbol="BTC",
        event_ts=NOW,
        resolved_at=None,
        decision="WAIT",
        direction="LONG",
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        canonical_regime="TREND",
        factors=FACTORS,
        source_feature_snapshot="BTC:current",
    )


def _reservoir_row(index: int) -> dict[str, object]:
    day_offset = index % 3
    event_ts = NOW - timedelta(days=day_offset + 1, minutes=index + 10)
    return {
        "source_signal_id": uuid.uuid4(),
        "symbol": "BTC",
        "event_ts": event_ts,
        "outcome_available_at": event_ts + timedelta(minutes=5),
        "decision": "WAIT",
        "direction": "LONG",
        "model_version": "admission-v0.2",
        "feature_schema_version": "feature-store-v1",
        "canonical_regime": "TREND",
        "factors": FACTORS,
        "signed_outcome_bps": 10.0 if index % 2 == 0 else -5.0,
        "mfe_bps": 20.0,
        "mae_bps": 7.0,
        "calculation_version": "outcome-v1",
        "source_feature_snapshot": f"BTC:snapshot:{index}",
        "lineage_reference": f"sha256:{index:064x}",
    }


class RecordingConnection:
    def __init__(self, rows: list[dict[str, object]]) -> None:
        self.rows = rows
        self.query = ""
        self.args: tuple[object, ...] = ()

    async def fetch(self, query: str, *args: object):
        self.query = query
        self.args = args
        return self.rows


class ReservoirMemoryPublisherTests(unittest.IsolatedAsyncioTestCase):
    async def test_history_read_is_reservoir_only_and_fail_closed(self):
        conn = RecordingConnection([_reservoir_row(0)])
        rows = await _load_reservoir_history(conn, _current())  # type: ignore[arg-type]
        sql = " ".join(conn.query.lower().split())

        self.assertEqual(len(rows), 1)
        self.assertIn("from veto.decision_memory_outcome_states", sql)
        self.assertIn("semantic_scope='descriptive_only'", sql)
        self.assertIn("grants_decision_authority=false", sql)
        self.assertIn("grants_risk_authority=false", sql)
        self.assertIn("grants_execution_authority=false", sql)
        self.assertNotIn("feature_snapshots", sql)
        self.assertNotIn("admission_replay_snapshots", sql)

    async def test_similarity_requires_real_sample_and_three_calendar_periods(self):
        current = _current()
        conn = RecordingConnection([_reservoir_row(i) for i in range(MINIMUM_SAMPLE)])
        history = await _load_reservoir_history(conn, current)  # type: ignore[arg-type]
        result = build_reservoir_similarity(current, history)

        self.assertTrue(result.available)
        self.assertGreaterEqual(result.sample_size, MINIMUM_SAMPLE)
        self.assertGreaterEqual(result.unique_periods, MINIMUM_PERIODS)
        self.assertEqual(result.methodology_version, RESERVOIR_SIMILARITY_VERSION)
        self.assertEqual(result.confidence, "MODERATE")
        self.assertTrue(result.descriptive_only)
        self.assertGreaterEqual(len(result.analogues), 3)
        self.assertLessEqual(len(result.analogues), 5)

    async def test_similarity_suppresses_when_sample_is_thin(self):
        current = _current()
        conn = RecordingConnection([_reservoir_row(i) for i in range(MINIMUM_SAMPLE - 1)])
        history = await _load_reservoir_history(conn, current)  # type: ignore[arg-type]
        result = build_reservoir_similarity(current, history)

        self.assertFalse(result.available)
        self.assertEqual(result.suppression_reason, "INSUFFICIENT_SAMPLE")


if __name__ == "__main__":
    unittest.main()
