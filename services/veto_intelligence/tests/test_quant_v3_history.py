"""Offline capture, storage, replay and shadow gates."""

import asyncio
import json
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient

from veto_intelligence.market_storage import ClickHouseMarketSink
from veto_intelligence.quant_v3 import api, recorder
from veto_intelligence.quant_v3.exchange import HOUR, ExchangeAdapter
from veto_intelligence.quant_v3.history import History, decode, observation
from veto_intelligence.quant_v3.recorder import Recorder, changed, decode_liquidations
from veto_intelligence.quant_v3.replay import replay

T = 480000 * HOUR
A = ExchangeAdapter("binance", "BTC")


@pytest.fixture(autouse=True)
def enabled(monkeypatch):
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")


def candle(i=0, price=100, lag=0, adapter=A):
    t = T - i * HOUR
    return adapter.event(
        "candle",
        t,
        t + lag,
        {"open": price, "close": price, "low": price - 1, "high": price + 1, "volume_base": 10},
    )


def history_rows():
    rows = [candle(i, 100 + i * 0.01) for i in range(25)]
    rows.append(A.event("book", T, T, {"bid": 99, "ask": 101, "bid_base": 3, "ask_base": 1}))
    for i in range(11):
        t = T - i * 60000
        rows.append(A.event("funding", t, t, {"rate": 0.001 if i == 0 else i / 100000, "interval_h": 8}))
    return rows


def store_with(events):
    return AsyncMock(read=AsyncMock(return_value=events))


def line(event):
    obs = observation(event)
    return json.dumps(
        {
            "stream": obs.observation_type,
            "source_id": obs.sequence_id,
            "event_ms": event.event_ms,
            "received_ms": event.received_ms,
            "values_json": json.dumps(obs.values),
        }
    )


def test_durable_identity_and_actual_sink_json():
    first = candle()
    revision = candle(price=102, lag=5)
    assert observation(first).fingerprint == observation(first).fingerprint
    assert observation(first).fingerprint != observation(revision).fingerprint
    assert (
        observation(first).fingerprint
        != observation(candle(adapter=ExchangeAdapter("binance", "BTC", "4h"))).fingerprint
    )
    writes = []

    def handler(req):
        query = req.url.params["query"]
        if query.startswith("INSERT"):
            writes.append((query, [json.loads(l) for l in req.content.splitlines()]))
            return httpx.Response(200)
        assert req.url.params["param_instrument"] == "BTC-USDT:perpetual"
        assert req.url.params["param_cutoff"] == str(T + 5)
        assert req.url.params["param_candle"] == "quant.candle.1h"
        assert "ingestion_ts <=" in query and "provider_ts <=" in query
        return httpx.Response(200, text="\n".join([line(revision), line(first)]))

    async def run():
        sink = ClickHouseMarketSink("http://example.test", "default", "default", "")
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as sink.client:
            store = History(sink)
            await store.append([first, revision])
            assert await store.read(A, T + 5) == [revision]

    asyncio.run(run())
    assert "raw_observations" in writes[0][0] and "normalized_observations" in writes[1][0]
    raw = writes[0][1][0]
    assert json.loads(raw["raw_payload_json"])["quant_event"] == first.model_dump()
    assert raw["fingerprint"] == writes[1][1][0]["fingerprint"]
    assert writes[1][1][1]["ingestion_ts"] != writes[1][1][0]["ingestion_ts"]


def test_history_rejects_lookahead_revision_conflict_or_wrong_frame():
    with pytest.raises(ValueError):
        decode(A, [line(candle(lag=1))], T)
    with pytest.raises(ValueError):
        decode(A, [line(candle()), line(candle(price=101))], T)
    with pytest.raises(ValueError):
        decode(ExchangeAdapter("binance", "BTC", "4h"), [line(candle())], T)
    with pytest.raises(ValueError):
        changed([candle(price=110)], [candle()])
    assert changed([candle(lag=100)], [candle()]) == []
    assert changed([candle(price=102, lag=1)], [candle()]) == [candle(price=102, lag=1)]
    assert changed([candle()], [candle(price=101, lag=1)]) == []


def test_capture_skips_duplicate_bars_after_restart(monkeypatch):
    calls = []

    async def fake(adapter, client, **kw):
        calls.append((adapter.timeframe, kw["candles_only"], kw["include_candles"]))
        return ([candle(adapter=adapter)] if kw["include_candles"] else []), []

    monkeypatch.setattr(recorder, "poll", fake)
    store = store_with([])
    rec = Recorder("binance", "BTC", ("5m", "1h", "4h"))
    assert asyncio.run(rec.capture(store, None, now=lambda: T)) == (3, [])
    inserted = store.append.await_args.args[0]
    assert calls == [("5m", False, True), ("1h", True, True), ("4h", True, True)]
    assert asyncio.run(rec.capture(store, None, now=lambda: T + 1)) == (0, [])
    assert calls[3:] == [("5m", False, False)]
    store.read.return_value = inserted
    fresh = Recorder("binance", "BTC", rec.timeframes)
    assert asyncio.run(fresh.capture(store, None, now=lambda: T + 100)) == (0, [])


def test_no_watermark_after_failed_write_or_gap(monkeypatch):
    monkeypatch.setattr(recorder, "poll", AsyncMock(return_value=([candle()], [])))
    rec = Recorder("binance", "BTC", ("1h",))
    store = store_with([])
    store.append.side_effect = RuntimeError("sink not ready")
    with pytest.raises(RuntimeError):
        asyncio.run(rec.capture(store, None, now=lambda: T))
    assert not rec.closed
    store.append.side_effect = None
    recorder.poll.return_value = ([candle(2), candle()], [])
    assert "1h:HISTORY_GAP" in asyncio.run(rec.capture(store, None, now=lambda: T))[1]
    assert not rec.closed
    recorder.poll.return_value = ([candle(2), candle(1), candle()], [])
    asyncio.run(rec.capture(store, None, now=lambda: T))
    assert rec.closed == {"1h": T}


def test_restricted_access_halts_remaining_intervals_and_backs_off(monkeypatch):
    fn = AsyncMock(return_value=([], ["candles:HTTP_403"]))
    monkeypatch.setattr(recorder, "poll", fn)
    delays = []

    async def sleep(seconds):
        delays.append(seconds)
        raise asyncio.CancelledError

    monkeypatch.setattr(recorder.asyncio, "sleep", sleep)
    rec = Recorder("bybit", "BTC", ("5m", "1h"))
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(rec.run(store_with([]), None, asyncio.Semaphore(1), 10, False))
    assert delays == [300] and fn.await_count == 1 and not rec.closed


@pytest.mark.parametrize("mode", ["OFF", "DELAYED", "unexpected"])
def test_disabled_capture_never_polls_or_writes(mode, monkeypatch):
    monkeypatch.setenv("DATA_LICENSE_MODE", mode)
    fn = AsyncMock()
    monkeypatch.setattr(recorder, "poll", fn)
    store = store_with([])
    with pytest.raises(PermissionError):
        asyncio.run(Recorder("binance", "BTC", ("1h",)).capture(store, None))
    with pytest.raises(PermissionError):
        asyncio.run(replay(store, A, T, 25))
    fn.assert_not_awaited()
    store.append.assert_not_awaited()
    store.read.assert_not_awaited()


def test_ws_payload_side_identity_and_missing_updates():
    a = ExchangeAdapter("bybit", "BTC")
    msg = {
        "topic": "allLiquidation.BTCUSDT",
        "data": [{"T": T, "s": "BTCUSDT", "p": "100", "v": "2", "S": "Sell"}],
    }
    (event,) = decode_liquidations(a, msg, T + 1)
    assert event.values == {"price": 100, "size_quote": 200, "side": -1}
    b = {"e": "forceOrder", "o": {"T": T, "s": "BTCUSDT", "ap": "100", "z": "1.1", "S": "SELL"}}
    (liq,) = decode_liquidations(A, b, T + 3)
    assert liq.values["side"] == 1 and liq.received_ms == T + 3
    assert decode_liquidations(a, {"op": "ping"}, T) == []
    with pytest.raises(ValueError):
        decode_liquidations(a, {"op": "subscribe", "success": False}, T)
    with pytest.raises(ValueError):
        decode_liquidations(a, msg | {"topic": "allLiquidation.ETHUSDT"}, T)
    with pytest.raises(ValueError):
        decode_liquidations(A, {"e": "aggTrade"}, T)


def test_replay_shares_one_clock_and_keeps_research_separate():
    store = store_with(history_rows())
    result = asyncio.run(replay(store, A, T, 25))
    store.read.assert_awaited_once_with(A, T, bars=25)
    assert result["chart"].regime.model_dump() == result["atlas"]["regime"]
    assert result["coverage"] == {
        "expected": 25,
        "observed": 25,
        "missing_count": 0,
        "first_missing_end_ms": None,
    }
    assert all(s["status"] == "SHADOW" for s in result["strategies"])
    assert result["chart"].execution_authorized is result["execution_authorized"] is False
    assert result["chart"].scenario is None
    assert result["atlas"]["channels"]["liquidation"]["status"] == "UNAVAILABLE"
    assert len(result["strategies"]) == 2
    assert {s["strategy_id"] for s in result["strategies"]} == {"mean-reversion-v1", "funding-basis-v1"}


def test_missing_history_never_becomes_signal():
    rows = history_rows()
    rows.pop(6)
    data = asyncio.run(replay(store_with(rows), A, T, 25))
    assert data["coverage"]["first_missing_end_ms"] == T - 6 * HOUR
    assert all(s["signal"] is None for s in data["strategies"])
    rows = history_rows()[:-1]
    stale = asyncio.run(replay(store_with(rows), A, T + 5001, 25))
    assert all(s["status"] == "UNAVAILABLE" for s in stale["strategies"])
    with pytest.raises(ValueError):
        asyncio.run(replay(store_with([candle(lag=3)]), A, T, 25))


def test_recorded_api_never_falls_back_to_network(monkeypatch):
    monkeypatch.setenv("VETO_QUANT_INTERNAL_TOKEN", "h" * 32)
    monkeypatch.setattr(api, "clock", lambda: T)
    monkeypatch.setenv("VETO_RAW_STORE_MODE", "none")
    run_poll = AsyncMock()
    monkeypatch.setattr(api, "poll", run_poll)
    url = "/v3/history/binance/BTC?timeframe=1h&bars=25"
    client = TestClient(api.app)
    assert client.get(url).status_code == 403
    client.headers.update({"Authorization": "Bearer " + "h" * 32})
    assert client.get(url).status_code == 503
    assert client.get(url + f"&as_of_ms={T + 1}").status_code == 422

    @asynccontextmanager
    async def stub():
        yield store_with(history_rows())

    monkeypatch.setattr(api, "connect_history", stub)
    body = client.get(url).json()
    assert body["environment"] == "REPLAY" and not body["execution_authorized"]
    assert body["data"]["chart"]["context"]["as_of_ms"] == T
    monkeypatch.setenv("DATA_LICENSE_MODE", "OFF")
    assert client.get(url).status_code == 403
    run_poll.assert_not_awaited()


def test_transient_append_retry_keeps_original_receipt(monkeypatch):
    store = store_with([])
    store.append.side_effect = [httpx.ReadTimeout("lost acknowledgement"), None]
    pause = AsyncMock()
    monkeypatch.setattr(recorder.asyncio, "sleep", pause)
    events = [candle(lag=17)]
    asyncio.run(recorder.persist(store, events))
    assert [call.args[0] for call in store.append.await_args_list] == [events, events]
    pause.assert_awaited_once_with(1)


def test_storage_denial_and_exhausted_retries_do_not_acknowledge(monkeypatch):
    store = store_with([])
    pause = AsyncMock()
    monkeypatch.setattr(recorder.asyncio, "sleep", pause)
    request = httpx.Request("POST", "http://example.test")
    store.append.side_effect = httpx.HTTPStatusError("denied", request=request, response=httpx.Response(403))
    with pytest.raises(httpx.HTTPStatusError):
        asyncio.run(recorder.persist(store, [candle()]))
    pause.assert_not_awaited()
    store.append.reset_mock()
    store.append.side_effect = httpx.ConnectError("offline")
    with pytest.raises(httpx.ConnectError):
        asyncio.run(recorder.persist(store, [candle()]))
    assert store.append.await_count == 3
    assert [call.args[0] for call in pause.await_args_list] == [1, 2]
