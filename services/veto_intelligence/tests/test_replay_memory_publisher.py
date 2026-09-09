from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

from veto_intelligence.replay_memory_publisher import (
    PathStats,
    REPLAY_SIMILARITY_VERSION,
    ReplayState,
    _directional_path,
    _load_paths,
    build_replay_similarity,
)


NOW = datetime(2026, 9, 7, 12, 0, tzinfo=timezone.utc)
FACTORS = {
    "microstructure": 30.0,
    "crowding": -10.0,
    "macro": 5.0,
    "positioning": 20.0,
    "liquidity_penalty": 8.0,
    "event_penalty": 0.0,
}


def _state(index: int, *, day_offset: int, direction: str = "LONG") -> ReplayState:
    event_ts = NOW - timedelta(days=day_offset, minutes=index + 1)
    return ReplayState(
        replay_id=index + day_offset * 1000,
        symbol="BTC",
        event_ts=event_ts,
        resolved_at=event_ts + timedelta(minutes=5),
        decision="WAIT",
        direction=direction,
        model_version="admission-v0.2",
        feature_schema_version="features-v2",
        canonical_regime="BALANCED",
        factors={**FACTORS, "microstructure": 30.0 + (index % 3)},
        forward_return_bps=10.0 if index % 2 == 0 else -5.0,
        source_feature_snapshot=f"snapshot-{day_offset}-{index}",
    )


def test_short_outcome_and_path_are_direction_adjusted() -> None:
    result = _directional_path(
        direction="SHORT",
        raw_outcome_bps=100.0,
        path=PathStats(entry_price=100.0, minimum_price=98.0, maximum_price=101.0),
    )
    assert result == (-100.0, 200.0, 100.0)


def test_replay_similarity_requires_and_preserves_multiple_periods() -> None:
    current = ReplayState(
        replay_id=99999,
        symbol="BTC",
        event_ts=NOW,
        resolved_at=None,
        decision="WAIT",
        direction="LONG",
        model_version="admission-v0.2",
        feature_schema_version="features-v2",
        canonical_regime="BALANCED",
        factors=FACTORS,
        forward_return_bps=None,
        source_feature_snapshot="snapshot-current",
    )
    history = tuple(
        _state(index, day_offset=1 if index < 20 else 2)
        for index in range(40)
    )
    paths = {
        row.replay_id: PathStats(
            entry_price=100.0,
            minimum_price=99.5,
            maximum_price=101.0,
        )
        for row in history
    }

    result = build_replay_similarity(current, history, paths)

    assert result.available is True
    assert result.sample_size == 40
    assert result.unique_periods == 2
    assert result.methodology_version == REPLAY_SIMILARITY_VERSION
    assert result.confidence == "MODERATE"
    assert len(result.analogues) == 5
    assert all(row.mfe_bps >= 0 and row.mae_bps >= 0 for row in result.analogues)
    assert all(row.lineage_reference.startswith("sha256:") for row in result.analogues)


def test_replay_similarity_suppresses_single_period_even_with_enough_rows() -> None:
    current = ReplayState(
        replay_id=99999,
        symbol="BTC",
        event_ts=NOW,
        resolved_at=None,
        decision="WAIT",
        direction="LONG",
        model_version="admission-v0.2",
        feature_schema_version="features-v2",
        canonical_regime="BALANCED",
        factors=FACTORS,
        forward_return_bps=None,
        source_feature_snapshot="snapshot-current",
    )
    history = tuple(_state(index, day_offset=1) for index in range(40))
    paths = {
        row.replay_id: PathStats(100.0, 99.5, 101.0)
        for row in history
    }

    result = build_replay_similarity(current, history, paths)

    assert result.available is False
    assert result.sample_size == 40
    assert result.suppression_reason == "INSUFFICIENT_PERIOD_DIVERSITY"


def test_path_lookup_keeps_canonical_symbol_equality_indexable() -> None:
    class RecordingConnection:
        def __init__(self) -> None:
            self.query = ""
            self.ids: list[int] = []

        async def fetch(self, query: str, ids: list[int]):
            self.query = query
            self.ids = ids
            return [
                {
                    "id": ids[0],
                    "entry_price": 100.0,
                    "minimum_price": 99.0,
                    "maximum_price": 102.0,
                }
            ]

    row = _state(1, day_offset=1)
    conn = RecordingConnection()

    paths = asyncio.run(_load_paths(conn, (row,)))  # type: ignore[arg-type]
    sql = " ".join(conn.query.lower().split())

    assert conn.ids == [row.replay_id]
    assert "upper(f.symbol)" not in sql
    assert "upper(f0.symbol)" not in sql
    assert "f.symbol=a.symbol" in sql
    assert "f0.symbol=a.symbol" in sql
    assert paths[row.replay_id] == PathStats(100.0, 99.0, 102.0)
