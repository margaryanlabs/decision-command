from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from veto_intelligence.signal_memory_publisher import (
    HISTORY_BUCKETS,
    ROWS_PER_BUCKET,
    SIGNAL_MEMORY_SIMILARITY_VERSION,
    PathStats,
    SignalState,
    _directional_path,
    _load_current,
    _load_history,
    _load_paths,
    build_signal_similarity,
)


NOW = datetime(2026, 9, 9, 17, 59, tzinfo=timezone.utc)
FACTORS = {
    "microstructure": 30.0,
    "crowding": -10.0,
    "macro": 5.0,
    "positioning": 20.0,
    "liquidity_penalty": 8.0,
    "event_penalty": 0.0,
}


def _state(index: int, *, hour_offset: int, minute_offset: int = 0) -> SignalState:
    observed = NOW - timedelta(hours=hour_offset, minutes=minute_offset)
    return SignalState(
        source_id=f"signal-{hour_offset}-{index}",
        symbol="BTC",
        event_ts=observed,
        resolved_at=observed + timedelta(minutes=5),
        decision="WAIT",
        direction="LONG",
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        canonical_regime="BALANCED",
        factors={**FACTORS, "microstructure": 30.0 + (index % 3)},
        source_feature_snapshot=f"snapshot-{hour_offset}-{index}",
    )


def _current() -> SignalState:
    return SignalState(
        source_id="current",
        symbol="BTC",
        event_ts=NOW,
        resolved_at=None,
        decision="WAIT",
        direction="LONG",
        model_version="admission-v0.2",
        feature_schema_version="feature-store-v1",
        canonical_regime="BALANCED",
        factors=FACTORS,
        source_feature_snapshot="snapshot-current",
    )


def test_directional_path_uses_measured_exit_and_adjusts_short() -> None:
    long_result = _directional_path(
        direction="LONG",
        path=PathStats(100.0, 101.0, 98.0, 102.0),
    )
    short_result = _directional_path(
        direction="SHORT",
        path=PathStats(100.0, 101.0, 98.0, 102.0),
    )

    assert long_result == (100.0, 200.0, 200.0)
    assert short_result == (-100.0, 200.0, 200.0)


def test_signal_similarity_uses_hourly_temporal_diversity() -> None:
    history = tuple(
        _state(hour * 10 + row, hour_offset=hour, minute_offset=row)
        for hour in range(1, 6)
        for row in range(8)
    )
    paths = {
        row.source_id: PathStats(100.0, 101.0 if index % 2 == 0 else 99.5, 99.0, 102.0)
        for index, row in enumerate(history)
    }

    result = build_signal_similarity(_current(), history, paths)

    assert result.available is True
    assert result.sample_size == 40
    assert result.unique_periods == 5
    assert result.methodology_version == SIGNAL_MEMORY_SIMILARITY_VERSION
    assert len(result.analogues) == 5
    assert all("T" in period and period.endswith(":00Z") for period in result.data_periods)
    assert all(row.lineage_reference.startswith("sha256:") for row in result.analogues)


def test_signal_similarity_suppresses_single_hour() -> None:
    history = tuple(_state(index, hour_offset=1, minute_offset=index) for index in range(40))
    paths = {row.source_id: PathStats(100.0, 101.0, 99.0, 102.0) for row in history}

    result = build_signal_similarity(_current(), history, paths)

    assert result.available is False
    assert result.sample_size == 40
    assert result.unique_periods == 1
    assert result.suppression_reason == "INSUFFICIENT_PERIOD_DIVERSITY"


def test_current_lookup_uses_indexed_signal_history_not_replay_heap() -> None:
    class RecordingConnection:
        def __init__(self) -> None:
            self.query = ""
            self.symbol = ""

        async def fetchrow(self, query: str, symbol: str):
            self.query = query
            self.symbol = symbol
            return {
                "id": uuid.uuid4(),
                "symbol": "BTC",
                "event_ts": NOW,
                "decision": "WAIT",
                "score": 50.0,
                "confidence": 0.5,
                "model_version": "admission-v0.2",
                "direction": "long",
                "evidence": {
                    "candidate_direction": "long",
                    "feature_schema_version": "feature-store-v1",
                    "source_feature_snapshot": "snapshot-current",
                    "canonical_regime": "BALANCED",
                    "factors": FACTORS,
                },
            }

    conn = RecordingConnection()
    state = asyncio.run(_load_current(conn, "btc"))  # type: ignore[arg-type]
    sql = " ".join(conn.query.lower().split())

    assert conn.symbol == "BTC"
    assert "from veto.signal_observations" in sql
    assert "admission_replay_snapshots" not in sql
    assert "where symbol=$1" in sql
    assert "order by created_at desc,score desc,direction asc" in sql
    assert state is not None and state.direction == "LONG"


def test_history_lookup_is_bounded_by_hourly_symbol_ranges() -> None:
    class RecordingConnection:
        def __init__(self) -> None:
            self.query = ""
            self.args: tuple[object, ...] = ()

        async def fetch(self, query: str, *args: object):
            self.query = query
            self.args = args
            return []

    conn = RecordingConnection()
    rows = asyncio.run(_load_history(conn, _current()))  # type: ignore[arg-type]
    sql = " ".join(conn.query.lower().split())

    assert rows == ()
    assert "generate_series" in sql
    assert "from veto.signal_observations" in sql
    assert "admission_replay_snapshots" not in sql
    assert "where symbol=$1" in sql
    assert "created_at >= b.bucket_start" in sql
    assert conn.args[-2:] == (HISTORY_BUCKETS, ROWS_PER_BUCKET)


def test_path_lookup_uses_candidate_timestamps_and_constant_symbol() -> None:
    class RecordingConnection:
        def __init__(self) -> None:
            self.query = ""
            self.args: tuple[object, ...] = ()

        async def fetch(self, query: str, *args: object):
            self.query = query
            self.args = args
            return [
                {
                    "source_id": "signal-1-1",
                    "entry_price": 100.0,
                    "exit_price": 101.0,
                    "minimum_price": 99.0,
                    "maximum_price": 102.0,
                }
            ]

    row = _state(1, hour_offset=1)
    conn = RecordingConnection()
    paths = asyncio.run(_load_paths(conn, (row,)))  # type: ignore[arg-type]
    sql = " ".join(conn.query.lower().split())

    assert "unnest($1::text[],$2::timestamptz[])" in sql
    assert "f0.symbol=$3" in sql
    assert "f5.symbol=$3" in sql
    assert "f.symbol=$3" in sql
    assert "admission_replay_snapshots" not in sql
    assert conn.args[0] == [row.source_id]
    assert conn.args[2] == "BTC"
    assert paths[row.source_id] == PathStats(100.0, 101.0, 99.0, 102.0)
