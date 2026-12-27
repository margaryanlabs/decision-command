import asyncio

import httpx
import pytest

from veto_intelligence.quant_v3.atlas import Snapshot, project
from veto_intelligence.quant_v3.exchange import HOUR, VENUES, ExchangeAdapter, freshness
from veto_intelligence.quant_v3.feeds import poll

T = 480000 * HOUR
A = ExchangeAdapter("binance", "BTC")


@pytest.fixture(autouse=True)
def internal(monkeypatch):
    monkeypatch.setenv("DATA_LICENSE_MODE", "INTERNAL")


def candle(t=T, price=100, adapter=A, lag=0):
    return adapter.event(
        "candle",
        t,
        t + lag,
        {"open": price, "high": price + 2, "low": price - 1, "close": price, "volume_base": 2},
    )


def snap(*events, asof=T):
    return project(Snapshot(assets=["BTC", "ETH"], events=list(events), as_of_ms=asof))


@pytest.mark.parametrize("venue", VENUES)
def test_native_hourly_candles(venue):
    a = ExchangeAdapter(venue, "BTC")
    row = [T - HOUR, 100, 102, 99, 100, 2]
    payload = {
        "binance": [row + [T - 1]],
        "bybit": {"result": {"category": "linear", "symbol": "BTCUSDT", "list": [row]}},
        "okx": {"data": [row[:5] + [8, 2, 200, "1"]]},
        "hyperliquid": [
            {"s": "BTC", "i": "1h", "t": T - HOUR, "T": T - 1, "o": 100, "h": 102, "l": 99, "c": 100, "v": 2}
        ],
        "deribit": {
            "result": {
                "status": "ok",
                "ticks": [T - HOUR],
                "open": [100],
                "high": [102],
                "low": [99],
                "close": [100],
                "volume": [2],
            }
        },
    }[venue]
    assert a.candles(payload, T - 1) == []
    assert a.candles(payload, T) == [candle(adapter=a)]
    assert a.candles(payload, T)[0].canonical().instrument.asset == "BTC"


def test_closed_confirmation_required():
    a = ExchangeAdapter("okx", "BTC")
    assert not a.candles({"data": [[T - HOUR, 10, 11, 9, 10, 1, 1, 10, "0"]]}, T)
    with pytest.raises(ValueError):
        candle(lag=-1)
    with pytest.raises(ValueError):
        candle(price=float("nan"))


@pytest.mark.parametrize(
    ("venue", "row"),
    [
        ("binance", {"o": {"s": "BTCUSDT", "T": T, "ap": "100", "z": "2", "S": "SELL"}}),
        ("bybit", {"s": "BTCUSDT", "T": T, "p": "100", "v": "2", "S": "Buy"}),
        ("okx", {"instId": "BTC-USDT-SWAP", "detail": {"ts": T, "bkPx": 100, "sz": 20, "posSide": "long"}}),
        (
            "hyperliquid",
            {
                "coin": "BTC",
                "time": T,
                "px": 100,
                "sz": 2,
                "side": "A",
                "user": "x",
                "liquidation": {"liquidatedUser": "x"},
            },
        ),
        (
            "deribit",
            {
                "instrument_name": "BTC-PERPETUAL",
                "timestamp": T,
                "price": 100,
                "amount": 200,
                "liquidation": "M",
                "direction": "buy",
            },
        ),
    ],
)
def test_liquidation_units(venue, row):
    e = ExchangeAdapter(venue, "BTC").liquidation(row, T, contract_base=0.1)
    assert e.values == {"price": 100, "size_quote": 200, "side": 1}


def test_missing_is_not_zero_and_aggregate_quorum():
    result = snap(candle(), candle(adapter=ExchangeAdapter("deribit", "BTC")))
    assert result["markets"][0]["channels"]["liquidation"]["status"] == "UNAVAILABLE"
    assert all(r["close"] is None for r in result["composites"])
    result = snap(candle(), candle(adapter=ExchangeAdapter("okx", "BTC"), price=102))
    assert result["composites"][1]["close"] == 101
    assert len(result["markets"]) == 10


def test_lookahead_duplicates_and_gaps():
    history = [candle(T - i * HOUR, 100 - i) for i in range(25)]
    baseline = snap(*history)
    assert baseline == snap(*reversed(history), candle(), candle(price=200, lag=1), candle(T + HOUR))
    assert baseline["markets"][0]["regime"]["primary"] == "TREND"
    assert baseline["breadth"][1]["covered"] == 1
    assert snap(*history[:4], *history[5:])["markets"][0]["regime"] is None
    with pytest.raises(ValueError):
        snap(candle(), candle(price=200))


def test_rights_and_age(monkeypatch):
    for age, state in [(0, "LIVE"), (HOUR, "DELAYED"), (HOUR * 2, "STALE")]:
        assert freshness("candle", T, T + age, "INTERNAL") == state
    monkeypatch.setenv("DATA_LICENSE_MODE", "unrecognized")
    assert snap(candle())["markets"][0]["status"] == "UNAVAILABLE"
    monkeypatch.setenv("DATA_LICENSE_MODE", "DELAYED")
    assert snap(candle(), asof=T + 59999)["markets"][0]["status"] == "UNAVAILABLE"
    assert snap(candle(), asof=T + 60000)["markets"][0]["status"] == "DELAYED"


def test_matrix_and_book():
    funding = A.event("funding", T, T, {"rate": 0.001, "interval_h": 4})
    oi = A.event("oi", T, T, {"oi_quote": 2000})
    book = A.event("book", T, T, {"bid": 99, "ask": 101, "bid_base": 1, "ask_base": 2})
    assert snap(oi)["markets"][0]["funding_vs_oi"] is None
    row = snap(oi, funding, book)["markets"][0]
    assert row["funding_vs_oi"]["rate_8h_linear"] == 0.002
    assert row["liquidity_stress"]["spread_bps"] == 200
    assert snap(oi, funding, asof=T + 600000)["markets"][0]["funding_vs_oi"] is None


def test_bybit_rest_mock_and_denial(monkeypatch):
    def handler(request):
        if request.url.path.endswith("/kline"):
            data = {"category": "linear", "symbol": "BTCUSDT", "list": [[T - HOUR, 100, 102, 99, 100, 2]]}
        else:
            data = {
                "list": [
                    {
                        "symbol": "BTCUSDT",
                        "openInterestValue": "500",
                        "bid1Price": "99",
                        "bid1Size": "5",
                        "ask1Price": "101",
                        "ask1Size": "2",
                        "fundingRate": ".001",
                        "fundingIntervalHour": "8",
                    }
                ]
            }
        return httpx.Response(200, json={"result": data, "time": T, "retCode": 0})

    async def run(transport):
        async with httpx.AsyncClient(transport=httpx.MockTransport(transport)) as client:
            return await poll(ExchangeAdapter("bybit", "BTC"), client, now=lambda: T)

    events, err = asyncio.run(run(handler))
    assert not err and {r.kind for r in events} == {"oi", "funding", "candle", "book"}
    events, err = asyncio.run(run(lambda _: httpx.Response(403)))
    assert not events and len(err) == 2
    monkeypatch.delenv("DATA_LICENSE_MODE")
    assert asyncio.run(run(lambda _: pytest.fail("unexpected request"))) == ([], ["LICENSE_OFF"])
