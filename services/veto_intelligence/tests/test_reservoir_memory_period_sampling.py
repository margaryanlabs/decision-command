from __future__ import annotations

import unittest
import uuid
from datetime import datetime, timezone

from veto_intelligence.reservoir_memory_publisher import (
    MINIMUM_PERIODS,
    RESERVOIR_HISTORY_LIMIT,
    _load_reservoir_history,
)
from veto_intelligence.signal_memory_publisher import SignalState


NOW = datetime(2026, 9, 9, 23, 20, tzinfo=timezone.utc)
FACTORS = {
    "microstructure": 20.0,
    "crowding": 10.0,
    "macro": 5.0,
    "positioning": 8.0,
    "liquidity_penalty": 3.0,
    "event_penalty": 0.0,
}


def _current() -> SignalState:
    return SignalState(
        source_id=str(uuid.uuid4()),
        symbol="SUI",
        event_ts=NOW,
        resolved_at=None,
        decision="VETO",
        direction="SHORT",
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        canonical_regime="TREND",
        factors=FACTORS,
        source_feature_snapshot="SUI:current",
    )


class RecordingConnection:
    def __init__(self) -> None:
        self.query = ""
        self.args: tuple[object, ...] = ()

    async def fetch(self, query: str, *args: object):
        self.query = query
        self.args = args
        return []


class ReservoirPeriodSamplingTests(unittest.IsolatedAsyncioTestCase):
    async def test_history_is_stratified_across_required_calendar_periods(self):
        conn = RecordingConnection()
        await _load_reservoir_history(conn, _current())  # type: ignore[arg-type]
        sql = " ".join(conn.query.lower().split())

        self.assertIn("generate_series(0,$7::int - 1)", sql)
        self.assertIn("date_trunc('day',$6::timestamptz)", sql)
        self.assertIn("cross join lateral", sql)
        self.assertIn("event_ts >= p.period_start", sql)
        self.assertIn("event_ts < p.period_start + interval '1 day'", sql)
        self.assertNotIn("order by event_ts desc,source_signal_id desc limit $7", sql)
        self.assertEqual(conn.args[6], MINIMUM_PERIODS)
        self.assertEqual(conn.args[7], RESERVOIR_HISTORY_LIMIT // MINIMUM_PERIODS)
        self.assertEqual(conn.args[8], RESERVOIR_HISTORY_LIMIT)

    async def test_history_limit_must_cover_every_required_period(self):
        conn = RecordingConnection()
        with self.assertRaises(ValueError):
            await _load_reservoir_history(  # type: ignore[arg-type]
                conn,
                _current(),
                limit=MINIMUM_PERIODS - 1,
            )


if __name__ == "__main__":
    unittest.main()
