import asyncio

import httpx
import os
import unittest
from unittest.mock import patch

from veto_intelligence.quant_v3.backfill_hourly import BARS, COLLECTOR_WINDOW, fill
from veto_intelligence.quant_v3.exchange import HOUR, ExchangeAdapter

LATEST = 1000 * HOUR
NOW = LATEST + 1000


class Store:
    def __init__(self):
        self.events = {}
        for asset in ("BTC", "ETH"):
            a = ExchangeAdapter("binance", asset)
            self.events[asset] = [a.event("candle", LATEST-i*HOUR, NOW-1,
                                      {"open": 1, "high": 2, "low": 1, "close": 1,
                                       "volume_base": 1}) for i in range(51)]
        self.calls = []

    async def read(self, adapter, cutoff, bars):
        return [e for e in self.events[adapter.asset] if e.received_ms <= cutoff]

    async def append(self, events):
        self.calls.append(events)
        for e in events:
            self.events[e.asset].append(e)


def payload():
    return [[t, "1", "2", "1", "1", "1", t+HOUR-1, "1", 1, "1", "1", "0"]
            for t in range(LATEST-BARS*HOUR, LATEST, HOUR)]


def exercise_dry_run_and_idempotent_apply():

    def response(request):
        assert request.url.path == "/fapi/v1/klines"
        assert request.url.params["symbol"] in ("BTCUSDT", "ETHUSDT")
        assert int(request.url.params["endTime"]) == LATEST-1
        assert int(request.url.params["startTime"]) == LATEST-BARS*HOUR
        return httpx.Response(200, json=payload())

    async def scenario():
        s = Store()
        async with httpx.AsyncClient(transport=httpx.MockTransport(response)) as c:
            before = await fill(s, c, now=lambda: NOW)
            assert [r["eligible"] for r in before] == [249,249]
            assert not s.calls
            applied = await fill(s, c, apply=True, now=lambda: NOW)
            assert [r["submitted"] for r in applied] == [249,249]
            for batch in s.calls:
                assert all(e.received_ms == NOW and e.source_id.startswith("backfill:")
                           and e.event_ms <= LATEST-COLLECTOR_WINDOW*HOUR for e in batch)
            assert len(await s.read(ExchangeAdapter("binance", "BTC"), NOW-1, BARS)) == 51
            assert all(len(v) == BARS for v in s.events.values())
            repeat = await fill(s, c, apply=True, now=lambda: NOW)
            assert [r["submitted"] for r in repeat] == [0,0]
            assert len(s.calls) == 2
    asyncio.run(scenario())


def exercise_rejects_bad_source_before_any_write(test, bad):

    def response(request):
        p = payload()
        if request.url.params["symbol"] == "ETHUSDT":
            if bad=="http":
                return httpx.Response(429)
            if bad=="missing": p.pop()
            if bad=="duplicate": p[-1] = p[0]
            if bad=="future":
                p[-1][0] += HOUR
                p[-1][6] += HOUR
        return httpx.Response(200, json=p)

    async def scenario():
        s = Store()
        async with httpx.AsyncClient(transport=httpx.MockTransport(response)) as c:
            with test.assertRaises((ValueError, httpx.HTTPStatusError, PermissionError)):
                await fill(s,c,apply=True,now=lambda: NOW)
        assert not s.calls
    asyncio.run(scenario())

class BackfillTests(unittest.TestCase):
    def test_idempotent(self):
        with patch.dict(os.environ, {"DATA_LICENSE_MODE":"INTERNAL", "EXECUTION_AUTHORIZED":"false"}):
            exercise_dry_run_and_idempotent_apply()

    def test_rejects_bad_sources(self):
        for bad in ("missing", "duplicate", "http", "future", "lock", "license"):
            with self.subTest(bad=bad), patch.dict(os.environ, {
                "DATA_LICENSE_MODE":"OFF" if bad=="license" else "INTERNAL",
                "EXECUTION_AUTHORIZED":"true" if bad=="lock" else "false",
            }):
                exercise_rejects_bad_source_before_any_write(self, bad)
