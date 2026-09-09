from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from veto_intelligence.canonical import AssetClass, NormalizationState
from veto_intelligence.massive_xau_market_data import (
    MASSIVE_API_BASE,
    MASSIVE_XAU_API_PATH,
    MASSIVE_XAU_PROVIDER_SYMBOL,
    MASSIVE_XAU_SOURCE_REFERENCE,
    MassiveXauClient,
    MassiveXauPayloadError,
    XAU_INSTRUMENT,
    load_massive_xau_runtime_config,
    normalize_xau_snapshot,
    publish_xau_once,
)


def _clear_xau_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in (
        "VETO_MASSIVE_XAU_ENABLED",
        "MASSIVE_API_KEY",
        "VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED",
        "VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED",
        "VETO_MASSIVE_XAU_POLL_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)


def test_xau_runtime_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    _clear_xau_env(monkeypatch)
    config = load_massive_xau_runtime_config(raw_store_mode="none")
    assert config.enabled is False
    assert config.api_key == ""
    assert config.poll_seconds == 15.0


def test_xau_runtime_requires_separate_key_rights_and_realtime_entitlement(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _clear_xau_env(monkeypatch)
    monkeypatch.setenv("VETO_MASSIVE_XAU_ENABLED", "true")
    with pytest.raises(RuntimeError, match="MASSIVE_API_KEY"):
        load_massive_xau_runtime_config(raw_store_mode="clickhouse")

    monkeypatch.setenv("MASSIVE_API_KEY", "server-only-test-key")
    with pytest.raises(RuntimeError, match="XAU_COMMERCIAL_RIGHTS"):
        load_massive_xau_runtime_config(raw_store_mode="clickhouse")

    monkeypatch.setenv("VETO_MASSIVE_XAU_COMMERCIAL_RIGHTS_ACKNOWLEDGED", "true")
    with pytest.raises(RuntimeError, match="XAU_REALTIME_ENTITLEMENT"):
        load_massive_xau_runtime_config(raw_store_mode="clickhouse")

    monkeypatch.setenv("VETO_MASSIVE_XAU_REALTIME_ENTITLEMENT_ACKNOWLEDGED", "true")
    with pytest.raises(RuntimeError, match="VETO_RAW_STORE_MODE=clickhouse"):
        load_massive_xau_runtime_config(raw_store_mode="none")

    config = load_massive_xau_runtime_config(raw_store_mode="clickhouse")
    assert config.enabled is True
    assert config.api_key == "server-only-test-key"


def test_xau_canonical_contract_is_real_commodity_spot_not_proxy() -> None:
    assert XAU_INSTRUMENT.asset == "XAU"
    assert XAU_INSTRUMENT.quote_currency == "USD"
    assert XAU_INSTRUMENT.asset_class is AssetClass.COMMODITY
    assert XAU_INSTRUMENT.provider_symbol == "C:XAUUSD"
    assert XAU_INSTRUMENT.canonical_id == "XAU-USD:spot"
    assert "ETF" not in XAU_INSTRUMENT.provider_symbol


def test_xau_quote_mid_uses_provider_timestamp_and_preserves_bid_ask() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    row = normalize_xau_snapshot(
        {
            "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
            "lastQuote": {
                "a": 3650.20,
                "b": 3649.80,
                "t": int(observed.timestamp() * 1_000),
                "x": 48,
            },
            "day": {"o": 3610.0, "h": 3660.0, "l": 3600.0, "c": 3650.0},
            "prevDay": {"c": 3605.0},
            "todaysChange": 45.0,
            "todaysChangePerc": 1.248,
        },
        normalizer=NormalizationState(stale_after_seconds=120),
        ingested_at=observed + timedelta(seconds=10),
    )
    assert row.provider_timestamp == observed
    assert row.instrument.asset_class is AssetClass.COMMODITY
    assert row.values["price"] == pytest.approx(3650.0)
    assert row.values["bid"] == pytest.approx(3649.80)
    assert row.values["ask"] == pytest.approx(3650.20)
    assert row.values["price_source"] == "quote_mid"
    assert row.raw_reference is not None
    assert "apiKey" not in row.raw_reference
    assert "server-only" not in row.raw_reference
    assert "STALE_EVENT" not in row.quality_flags


def test_xau_crossed_quote_is_explicitly_blocking() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    row = normalize_xau_snapshot(
        {
            "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
            "lastQuote": {
                "a": 3649.0,
                "b": 3650.0,
                "t": int(observed.timestamp() * 1_000),
            },
        },
        normalizer=NormalizationState(stale_after_seconds=120),
        ingested_at=observed,
    )
    assert "CROSSED_MARKET" in row.quality_flags


def test_xau_rejects_nonpositive_quote() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)
    with pytest.raises(MassiveXauPayloadError, match="positive finite"):
        normalize_xau_snapshot(
            {
                "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
                "lastQuote": {
                    "a": 0,
                    "b": 3649.0,
                    "t": int(observed.timestamp() * 1_000),
                },
            },
            normalizer=NormalizationState(stale_after_seconds=120),
            ingested_at=observed,
        )


def test_xau_client_uses_bearer_header_and_never_query_key() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == MASSIVE_XAU_API_PATH
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        assert "apiKey" not in request.url.params
        return httpx.Response(
            200,
            json={
                "status": "OK",
                "ticker": {
                    "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
                    "lastQuote": {
                        "a": 3650.2,
                        "b": 3649.8,
                        "t": int(observed.timestamp() * 1_000),
                    },
                },
            },
        )

    async def exercise() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(base_url=MASSIVE_API_BASE, transport=transport) as client:
            row, issues = await MassiveXauClient(
                "server-only-test-key", client=client
            ).fetch(
                normalizer=NormalizationState(stale_after_seconds=120),
                ingested_at=observed,
            )
        assert row is not None
        assert issues == []
        assert row.values["price"] == pytest.approx(3650.0)

    asyncio.run(exercise())


class _RecordingSink:
    def __init__(self, events: list[str]) -> None:
        self.events = events

    async def write_observations(self, observations):  # noqa: ANN001
        assert tuple(observations)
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
        assert args[1] == "massive"
        assert args[2] == MASSIVE_XAU_PROVIDER_SYMBOL
        assert args[6] == MASSIVE_XAU_SOURCE_REFERENCE
        assert "apiKey" not in args[6]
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


def test_xau_public_projection_happens_only_after_raw_lineage_write() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        return httpx.Response(
            200,
            json={
                "status": "OK",
                "ticker": {
                    "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
                    "lastQuote": {
                        "a": 3650.2,
                        "b": 3649.8,
                        "t": int(observed.timestamp() * 1_000),
                    },
                },
            },
        )

    async def exercise() -> None:
        events: list[str] = []
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(base_url=MASSIVE_API_BASE, transport=transport) as client:
            written, issues = await publish_xau_once(
                _Pool(events),  # type: ignore[arg-type]
                _RecordingSink(events),  # type: ignore[arg-type]
                api_key="server-only-test-key",
                client=client,
                ingested_at=observed,
            )
        assert written == 1
        assert issues == []
        assert events == ["raw", "public"]

    asyncio.run(exercise())
