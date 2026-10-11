from __future__ import annotations

import asyncio

from veto_intelligence.data_health import publish_data_health


class FakeConnection:
    def __init__(self) -> None:
        self.calls: list[tuple[str, list[str]]] = []

    async def execute(self, sql: str, symbols: list[str]) -> str:
        self.calls.append((sql, symbols))
        return "INSERT 0 1"


class AcquireContext:
    def __init__(self, conn: FakeConnection) -> None:
        self.conn = conn

    async def __aenter__(self) -> FakeConnection:
        return self.conn

    async def __aexit__(self, exc_type, exc, tb) -> None:
        return None


class FakePool:
    def __init__(self) -> None:
        self.conn = FakeConnection()

    def acquire(self, *, timeout: float | None = None) -> AcquireContext:
        assert timeout is not None and timeout <= 10
        return AcquireContext(self.conn)


def test_data_health_is_one_set_based_database_round_trip() -> None:
    pool = FakePool()
    asyncio.run(publish_data_health(pool, ["BTC", "ETH"]))  # type: ignore[arg-type]

    assert len(pool.conn.calls) == 1
    sql, symbols = pool.conn.calls[0]
    assert symbols == ["BTC", "ETH"]
    assert "with health_rows as" in sql.lower()
    assert "insert into public.veto_data_health_latest" in sql.lower()
    assert "on conflict(dataset,instrument_id)" in sql.lower()
    assert "updated_at=excluded.updated_at" in sql.lower()
    assert "observed_at is null then 'PENDING'" in sql


def test_data_health_lookup_uses_indexable_symbol_predicate() -> None:
    """The old upper(feature_snapshots.symbol) forced a broad time-index scan."""
    pool = FakePool()
    asyncio.run(publish_data_health(pool, ["BTC", "ETH"]))  # type: ignore[arg-type]
    sql = pool.conn.calls[0][0].lower()
    assert "where f.symbol=upper(s.symbol)" in sql
    assert "order by f.event_ts desc limit 1" in sql
    assert "upper(symbol)=upper(s.symbol)" not in sql
    assert "f.event_ts" in sql
