from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from veto_intelligence.canonical import AssetClass, NormalizationState
from veto_intelligence.massive_market_data import (
    MASSIVE_API_BASE,
    MASSIVE_INSTRUMENTS,
    MassiveMarketDataClient,
    MassivePayloadError,
    load_massive_runtime_config,
    normalize_index_snapshot,
    normalize_stock_snapshot,
    publish_massive_market_data_once,
)


def _clear_massive_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in (
        "VETO_MASSIVE_ENABLED",
        "MASSIVE_API_KEY",
        "VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
        "VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
        "VETO_MASSIVE_SYMBOLS",
        "VETO_MASSIVE_POLL_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)


def test_massive_runtime_is_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_massive_env(monkeypatch)
    config = load_massive_runtime_config(raw_store_mode="none")
    assert config.enabled is False
    assert "NVDA" in config.symbols
    assert "SPX" in config.symbols
    assert "NDX" in config.symbols


def test_massive_runtime_fails_closed_without_key_or_entitlements(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _clear_massive_env(monkeypatch)
    monkeypatch.setenv("VETO_MASSIVE_ENABLED", "true")
    with pytest.raises(RuntimeError, match="MASSIVE_API_KEY"):
        load_massive_runtime_config(raw_store_mode="clickhouse")

    monkeypatch.setenv("MASSIVE_API_KEY", "server-only-test-key")
    with pytest.raises(RuntimeError, match="COMMERCIAL_RIGHTS"):
        load_massive_runtime_config(raw_store_mode="clickhouse")

    monkeypatch.setenv("VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED", "true")
    with pytest.raises(RuntimeError, match="REALTIME_ENTITLEMENT"):
        load_massive_runtime_config(raw_store_mode="clickhouse")


def test_massive_runtime_requires_raw_history(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_massive_env(monkeypatch)
    monkeypatch.setenv("VETO_MASSIVE_ENABLED", "true")
    monkeypatch.setenv("MASSIVE_API_KEY", "server-only-test-key")
    monkeypatch.setenv("VETO_MASSIVE_COMMERCIAL_RIGHTS_ACKNOWLEDGED", "true")
    monkeypatch.setenv("VETO_MASSIVE_REALTIME_ENTITLEMENT_ACKNOWLEDGED", "true")
    with pytest.raises(RuntimeError, match="VETO_RAW_STORE_MODE=clickhouse"):
        load_massive_runtime_config(raw_store_mode="none")

    config = load_massive_runtime_config(raw_store_mode="clickhouse")
    assert config.enabled is True
    assert config.poll_seconds == 15.0


def test_stock_snapshot_uses_provider_trade_timestamp_and_rejects_bad_price() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    payload = {
        "ticker": "NVDA",
        "lastTrade": {"p": 188.25, "s": 25, "t": int(observed.timestamp() * 1_000_000_000)},
        "day": {"o": 185.0, "h": 190.0, "l": 184.5, "c": 188.0, "v": 1000},
        "prevDay": {"c": 184.0},
        "todaysChange": 4.25,
        "todaysChangePerc": 2.31,
    }
    row = normalize_stock_snapshot(
        MASSIVE_INSTRUMENTS["NVDA"],
        payload,
        normalizer=NormalizationState(stale_after_seconds=120),
        ingested_at=observed + timedelta(seconds=30),
    )
    assert row.provider == "massive"
    assert row.provider_timestamp == observed
    assert row.instrument.asset_class is AssetClass.EQUITY
    assert row.values["price"] == 188.25
    assert row.values["price_source"] == "last_trade"
    assert row.raw_reference is not None and "apiKey" not in row.raw_reference
    assert "STALE_EVENT" not in row.quality_flags

    bad = {**payload, "lastTrade": {"p": 0, "s": 1, "t": int(observed.timestamp() * 1_000_000_000)}}
    with pytest.raises(MassivePayloadError, match="positive finite"):
        normalize_stock_snapshot(
            MASSIVE_INSTRUMENTS["NVDA"],
            bad,
            normalizer=NormalizationState(),
            ingested_at=observed,
        )


def test_stock_snapshot_minute_fallback_is_explicit() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    row = normalize_stock_snapshot(
        MASSIVE_INSTRUMENTS["AAPL"],
        {
            "ticker": "AAPL",
            "min": {"c": 236.5, "t": int(observed.timestamp() * 1_000)},
        },
        normalizer=NormalizationState(stale_after_seconds=120),
        ingested_at=observed,
    )
    assert row.values["price_source"] == "minute_close"
    assert "MINUTE_AGGREGATE_FALLBACK" in row.quality_flags


def test_index_snapshot_marks_non_realtime_provider_state() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    row = normalize_index_snapshot(
        MASSIVE_INSTRUMENTS["SPX"],
        {
            "ticker": "I:SPX",
            "value": 6500.25,
            "last_updated": int(observed.timestamp() * 1_000_000_000),
            "timeframe": "DELAYED",
            "market_status": "open",
            "session": {"open": 6480.0, "high": 6510.0, "low": 6475.0, "previous_close": 6460.0},
        },
        normalizer=NormalizationState(stale_after_seconds=120),
        ingested_at=observed,
    )
    assert row.instrument.asset_class is AssetClass.INDEX
    assert row.values["price"] == 6500.25
    assert row.values["timeframe"] == "DELAYED"
    assert "NON_REALTIME_PROVIDER_STATE" in row.quality_flags


def test_non_realtime_index_degrades_provider_quality() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    timestamp_ns = int(observed.timestamp() * 1_000_000_000)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        assert "apiKey" not in request.url.params
        return httpx.Response(
            200,
            json={
                "status": "OK",
                "results": [
                    {
                        "ticker": "I:SPX",
                        "value": 6500.25,
                        "last_updated": timestamp_ns,
                        "timeframe": "DELAYED",
                        "market_status": "open",
                    }
                ],
            },
        )

    async def exercise() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(base_url=MASSIVE_API_BASE, transport=transport) as client:
            rows, issues = await MassiveMarketDataClient(
                "server-only-test-key", client=client
            ).fetch(
                (MASSIVE_INSTRUMENTS["SPX"],),
                normalizer=NormalizationState(stale_after_seconds=120),
                ingested_at=observed,
            )
        assert len(rows) == 1
        assert any("NON_REALTIME_PROVIDER_STATE" in issue for issue in issues)

    asyncio.run(exercise())


class _RecordingSink:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    async def write_observations(self, observations):  # noqa: ANN001
        assert observations
        self.events.append("raw")


class _Transaction:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):  # noqa: ANN001
        return False


class _Connection:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    def transaction(self):
        return _Transaction()

    async def execute(self, *args):  # noqa: ANN002
        self.events.append("public")
        return "INSERT 0 1"


class _Acquire:
    def __init__(self, connection: _Connection) -> None:
        self.connection = connection

    async def __aenter__(self):
        return self.connection

    async def __aexit__(self, exc_type, exc, tb):  # noqa: ANN001
        return False


class _Pool:
    def __init__(self, events: list[str]) -> None:
        self.connection = _Connection(events)

    def acquire(self):
        return _Acquire(self.connection)


def test_public_projection_happens_only_after_raw_lineage_write(monkeypatch) -> None:
    class FixedClock(datetime):
        @classmethod
        def now(cls, tz=None):
            return observed.astimezone(tz)

    monkeypatch.setattr("veto_intelligence.massive_market_data.datetime", FixedClock)
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    timestamp_ns = int(observed.timestamp() * 1_000_000_000)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        assert "apiKey" not in request.url.params
        if request.url.path.endswith("/stocks/tickers"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "tickers": [
                        {
                            "ticker": "NVDA",
                            "lastTrade": {"p": 188.25, "s": 10, "t": timestamp_ns},
                        }
                    ],
                },
            )
        if request.url.path.endswith("/snapshot/indices"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "results": [
                        {
                            "ticker": "I:SPX",
                            "value": 6500.25,
                            "last_updated": timestamp_ns,
                            "timeframe": "REAL-TIME",
                            "market_status": "open",
                        }
                    ],
                },
            )
        raise AssertionError(f"unexpected request {request.url}")

    async def exercise() -> None:
        events: list[str] = []
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(base_url=MASSIVE_API_BASE, transport=transport) as client:
            written, issues = await publish_massive_market_data_once(
                _Pool(events),  # type: ignore[arg-type]
                _RecordingSink(events),  # type: ignore[arg-type]
                api_key="server-only-test-key",
                symbols=("NVDA", "SPX"),
                client=client,
            )
        assert written == 2
        assert issues == []
        assert events[0] == "raw"
        assert events[1:] == ["public", "public"]

    asyncio.run(exercise())
