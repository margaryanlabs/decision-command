from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone

import httpx

from veto_intelligence.massive_xau_market_data import (
    MASSIVE_API_BASE,
    MASSIVE_XAU_PROVIDER_SYMBOL,
    publish_xau_once,
)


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


def _response(observed: datetime, *, ask: float, bid: float) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "status": "OK",
            "ticker": {
                "ticker": MASSIVE_XAU_PROVIDER_SYMBOL,
                "lastQuote": {
                    "a": ask,
                    "b": bid,
                    "t": int(observed.timestamp() * 1_000),
                },
            },
        },
    )


def test_crossed_xau_quote_is_raw_only_and_never_public_latest() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        return _response(observed, ask=3649.0, bid=3650.0)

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
        assert written == 0
        assert any("CROSSED_MARKET" in issue for issue in issues)
        assert events == ["raw"]

    asyncio.run(exercise())


def test_stale_xau_quote_is_raw_only_and_never_public_latest() -> None:
    observed = datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc)

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("Authorization") == "Bearer server-only-test-key"
        return _response(observed, ask=3650.2, bid=3649.8)

    async def exercise() -> None:
        events: list[str] = []
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(base_url=MASSIVE_API_BASE, transport=transport) as client:
            written, issues = await publish_xau_once(
                _Pool(events),  # type: ignore[arg-type]
                _RecordingSink(events),  # type: ignore[arg-type]
                api_key="server-only-test-key",
                client=client,
                ingested_at=observed + timedelta(minutes=10),
            )
        assert written == 0
        assert any("STALE_EVENT" in issue for issue in issues)
        assert events == ["raw"]

    asyncio.run(exercise())
