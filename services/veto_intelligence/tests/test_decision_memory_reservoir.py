from __future__ import annotations

import unittest
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from veto_intelligence.decision_memory_reservoir import (
    RESERVOIR_ANCHOR_MULTIPLIER,
    RESERVOIR_DAYS,
    RESERVOIR_ROWS_PER_DAY_DIRECTION,
    _load_reservoir_candidates,
    materialize_reservoir_for_symbol,
)
from veto_intelligence.signal_memory_publisher import PathStats


NOW = datetime(2026, 9, 9, 17, 0, tzinfo=timezone.utc)
FACTORS = {
    "microstructure": 30.0,
    "crowding": -10.0,
    "macro": 5.0,
    "positioning": 20.0,
    "liquidity_penalty": 8.0,
    "event_penalty": 0.0,
}


def _row(signal_id: uuid.UUID | None = None) -> dict[str, object]:
    sid = signal_id or uuid.uuid4()
    return {
        "id": sid,
        "symbol": "BTC",
        "event_ts": NOW - timedelta(hours=2),
        "decision": "WAIT",
        "score": 50.0,
        "confidence": 0.5,
        "model_version": "admission-v0.2",
        "direction": "long",
        "evidence": {
            "candidate_direction": "long",
            "feature_schema_version": "feature-store-v1",
            "source_feature_snapshot": "BTC:snapshot",
            "canonical_regime": "BALANCED",
            "factors": FACTORS,
        },
    }


class RecordingConnection:
    def __init__(self, rows: list[dict[str, object]] | None = None) -> None:
        self.rows = rows or []
        self.fetch_query = ""
        self.fetch_args: tuple[object, ...] = ()
        self.execute_query = ""
        self.execute_args: tuple[object, ...] = ()

    async def fetch(self, query: str, *args: object):
        self.fetch_query = query
        self.fetch_args = args
        return self.rows

    async def execute(self, query: str, *args: object):
        self.execute_query = query
        self.execute_args = args
        return "INSERT 0 1"


class DecisionMemoryReservoirTests(unittest.IsolatedAsyncioTestCase):
    async def test_candidate_lookup_bounds_history_before_exact_directional_source_lookup(self):
        conn = RecordingConnection([_row()])

        rows = await _load_reservoir_candidates(conn, "btc")  # type: ignore[arg-type]
        sql = " ".join(conn.fetch_query.lower().split())

        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].symbol, "BTC")
        self.assertEqual(rows[0].direction, "LONG")
        self.assertIn("public.veto_live_decision_history", sql)
        self.assertIn("cross join lateral", sql)
        self.assertIn("date_trunc('day', now())", sql)
        self.assertIn("join veto.signal_observations", sql)
        self.assertIn("left join veto.decision_memory_outcome_states", sql)
        self.assertIn("h.source_long_event_ts", sql)
        self.assertIn("h.source_short_event_ts", sql)
        self.assertNotIn("h.model_version is not null", sql)
        self.assertNotIn("s.model_version=h.model_version", sql)
        self.assertNotIn("admission_replay_snapshots", sql)
        self.assertEqual(
            conn.fetch_args,
            (
                "BTC",
                RESERVOIR_DAYS,
                RESERVOIR_ROWS_PER_DAY_DIRECTION,
                RESERVOIR_ROWS_PER_DAY_DIRECTION * RESERVOIR_ANCHOR_MULTIPLIER,
                RESERVOIR_DAYS * RESERVOIR_ROWS_PER_DAY_DIRECTION * 2,
            ),
        )

    async def test_materializer_persists_measured_descriptive_state_without_authority(self):
        sid = uuid.uuid4()
        conn = RecordingConnection([_row(sid)])
        measured = PathStats(
            entry_price=100.0,
            exit_price=101.0,
            minimum_price=99.0,
            maximum_price=102.0,
        )

        with patch(
            "veto_intelligence.decision_memory_reservoir._load_paths",
            new=AsyncMock(return_value={str(sid): measured}),
        ):
            written = await materialize_reservoir_for_symbol(conn, "BTC")  # type: ignore[arg-type]

        sql = " ".join(conn.execute_query.lower().split())
        self.assertEqual(written, 1)
        self.assertIn("insert into veto.decision_memory_outcome_states", sql)
        self.assertIn("'descriptive_only',false,false,false", sql)
        self.assertIn("on conflict(source_signal_id) do nothing", sql)
        self.assertEqual(conn.execute_args[0], str(sid))
        self.assertEqual(conn.execute_args[1], "BTC")
        self.assertEqual(conn.execute_args[4], "WAIT")
        self.assertEqual(conn.execute_args[5], "LONG")
        self.assertAlmostEqual(float(conn.execute_args[12]), 100.0, places=6)
        self.assertAlmostEqual(float(conn.execute_args[13]), 200.0, places=6)
        self.assertAlmostEqual(float(conn.execute_args[14]), 100.0, places=6)


if __name__ == "__main__":
    unittest.main()
