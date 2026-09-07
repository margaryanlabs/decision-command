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

    def acquire(self) -> AcquireContext:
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
