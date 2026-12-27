from __future__ import annotations

import unittest
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

from veto_intelligence.decision_memory_reservoir import (
    RESERVOIR_PATH_CHUNK_SIZE,
    materialize_reservoir_for_symbol,
)
from veto_intelligence.signal_memory_publisher import PathStats, SignalState


NOW = datetime(2026, 9, 9, 18, 0, tzinfo=timezone.utc)
FACTORS = {
    "microstructure": 10.0,
    "crowding": 5.0,
    "macro": 2.0,
    "positioning": -3.0,
    "liquidity_penalty": 1.0,
    "event_penalty": 0.0,
}


def _state(index: int) -> SignalState:
    event_ts = NOW - timedelta(days=index % 3, minutes=index + 10)
    return SignalState(
        source_id=str(uuid.uuid4()),
        symbol="BTC",
        event_ts=event_ts,
        resolved_at=event_ts + timedelta(minutes=5),
        decision="WAIT",
        direction="LONG" if index % 2 == 0 else "SHORT",
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        canonical_regime="TREND",
        factors=FACTORS,
        source_feature_snapshot=f"BTC:snapshot:{index}",
    )


class ExecuteOnlyConnection:
    def __init__(self) -> None:
        self.execute_count = 0

    async def execute(self, query: str, *args: object):
        self.execute_count += 1
        return "INSERT 0 1"


class DecisionMemoryReservoirChunkingTests(unittest.IsolatedAsyncioTestCase):
    async def test_path_measurement_is_split_into_bounded_chunks(self):
        states = tuple(_state(index) for index in range(24))
        measured = PathStats(
            entry_price=100.0,
            exit_price=101.0,
            minimum_price=99.0,
            maximum_price=102.0,
        )

        async def load_paths(_conn: object, chunk: tuple[SignalState, ...] | list[SignalState]):
            self.assertLessEqual(len(chunk), RESERVOIR_PATH_CHUNK_SIZE)
            return {state.source_id: measured for state in chunk}

        conn = ExecuteOnlyConnection()
        with patch(
            "veto_intelligence.decision_memory_reservoir._load_reservoir_candidates",
            new=AsyncMock(return_value=states),
        ), patch(
            "veto_intelligence.decision_memory_reservoir._load_paths",
            new=AsyncMock(side_effect=load_paths),
        ) as path_mock:
            written = await materialize_reservoir_for_symbol(conn, "BTC")  # type: ignore[arg-type]

        self.assertEqual(path_mock.await_count, (len(states) + RESERVOIR_PATH_CHUNK_SIZE - 1) // RESERVOIR_PATH_CHUNK_SIZE)
        self.assertEqual([s.source_id for call in path_mock.await_args_list for s in call.args[1]],
                         [s.source_id for s in states])
        self.assertEqual(written, 24)
        self.assertEqual(conn.execute_count, 24)


if __name__ == "__main__":
    unittest.main()
