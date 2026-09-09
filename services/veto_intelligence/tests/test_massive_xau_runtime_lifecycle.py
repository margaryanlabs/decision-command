from __future__ import annotations

import asyncio
from types import SimpleNamespace

import veto_intelligence.massive_xau_market_data as xau


class _Sink:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    async def connect(self) -> None:
        self.events.append("raw_connect")

    async def close(self) -> None:
        self.events.append("raw_close")


class _LeaseConnection:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    async def fetchval(self, query: str, lock_id: int) -> bool:
        assert "pg_try_advisory_lock" in query
        assert lock_id == xau.MASSIVE_XAU_ADVISORY_LOCK_ID
        self.events.append("lease_acquire")
        return True

    async def execute(self, query: str, lock_id: int) -> None:
        assert "pg_advisory_unlock" in query
        assert lock_id == xau.MASSIVE_XAU_ADVISORY_LOCK_ID
        self.events.append("lease_release")


class _Pool:
    def __init__(self, events: list[str]) -> None:
        self.events = events
        self.connection = _LeaseConnection(events)

    async def acquire(self) -> _LeaseConnection:
        self.events.append("pool_acquire")
        return self.connection

    async def release(self, connection: _LeaseConnection) -> None:
        assert connection is self.connection
        self.events.append("pool_release")

    async def close(self) -> None:
        self.events.append("pool_close")


def test_xau_runtime_connects_raw_sink_before_worker_and_closes_everything(monkeypatch) -> None:  # noqa: ANN001
    events: list[str] = []
    sink = _Sink(events)
    pool = _Pool(events)

    monkeypatch.setattr(
        xau,
        "load_config",
        lambda: SimpleNamespace(
            raw_store_mode="clickhouse",
            clickhouse_url="https://clickhouse.invalid",
            clickhouse_database="default",
            clickhouse_username="default",
            clickhouse_password="secret",
            db_url="postgresql://example.invalid/postgres",
        ),
    )
    monkeypatch.setattr(xau, "build_raw_market_sink", lambda *args, **kwargs: sink)

    async def create_pool(*args, **kwargs):  # noqa: ANN002,ANN003
        events.append("pool_create")
        return pool

    async def worker(pool_arg, sink_arg, *, config):  # noqa: ANN001
        assert pool_arg is pool
        assert sink_arg is sink
        assert config.enabled is True
        events.append("worker")

    monkeypatch.setattr(xau.asyncpg, "create_pool", create_pool)
    monkeypatch.setattr(xau, "massive_xau_worker", worker)

    asyncio.run(
        xau.run_massive_xau_if_enabled(
            xau.MassiveXauRuntimeConfig(
                enabled=True,
                api_key="server-only-test-key",
                poll_seconds=15.0,
            )
        )
    )

    assert events == [
        "raw_connect",
        "pool_create",
        "pool_acquire",
        "lease_acquire",
        "worker",
        "lease_release",
        "pool_release",
        "pool_close",
        "raw_close",
    ]
