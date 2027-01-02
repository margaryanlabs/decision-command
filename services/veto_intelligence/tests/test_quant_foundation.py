"""Contract tests only. The inputs below are never evidence of market observations."""
import os
import random
import time
import unittest
from unittest.mock import patch

import httpx

from veto_intelligence.quant_v3 import api
from veto_intelligence.quant_v3.api_guard import InternalGuard
from veto_intelligence.quant_v3.recorded_macro import project_receipts


class Foundation(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.now = int(time.time() * 1000)
        token = "test-only-" * 5
        env = patch.dict(os.environ, VETO_QUANT_INTERNAL_TOKEN=token, EXECUTION_AUTHORIZED="false",
                         DATA_LICENSE_MODE="INTERNAL", VETO_QUANT_RECORDED_MACRO="0")
        env.start()
        self.addCleanup(env.stop)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=api.app), base_url="http://test",
                                        headers={"Authorization": "Bearer " + token})
        self.addAsyncCleanup(self.client.aclose)

    def packet(self, response):
        self.assertEqual(response.status_code, 200, response.text[:120])
        body = response.json()
        self.assertIs(body["execution_authorized"], False)
        self.assertEqual(body["environment"], "SIMULATION")
        self.assertEqual(body["schema"], "veto.quant.v3")
        self.assertEqual(response.headers["cache-control"], "no-store")
        return body["data"]

    async def test_atlas(self):
        request = {"assets": ["BTC"], "events": [], "as_of_ms": self.now}
        data = self.packet(await self.client.post("/v3/atlas", json=request))
        self.assertEqual(len(data["markets"]), 5)
        self.assertTrue(all(row["status"] == "UNAVAILABLE" for row in data["markets"]))
        self.assertFalse(any(row["sources"] for row in data["composites"]))
        self.assertEqual((await self.client.post("/v3/atlas", json=request | {"as_of_ms": self.now+60000})).status_code, 422)

    async def test_risk(self):
        plan = dict(instrument="BTC-USDT:perpetual", side="LONG", venue="binance", entry="100",
                    stop="90", target="120", quantity="1", step="1", tick="1", min_notional="1",
                    entry_fee="0.001", exit_fee="0.001", slippage="0.001", funding_cost_per_unit="1",
                    risk_budget="2", max_notional="100", available_margin="50", leverage="2", depth_base="3")
        data = self.packet(await self.client.post("/v3/risk", json={"plan": plan}))
        self.assertIs(data["execution_authorized"], False)
        self.assertFalse(data["interlocks"]["permission"])
        self.assertFalse(data["interlocks"]["sizing"])
        self.assertLess(float(data["math"]["stop_pnl"]), -10)
        self.assertNotEqual(data["sentinel"], "PASS")
        for change in ({"stop": "105"}, {"quantity": 1}, {"execution_authorized": True}):
            self.assertEqual((await self.client.post("/v3/risk", json={"plan": plan | change})).status_code, 422)

    async def test_overlay(self):
        end = self.now // 3600000 * 3600000
        bar = dict(venue="binance", asset="BTC", timeframe="1h", kind="candle", source_id="test-only",
                   event_ms=end, received_ms=end, values=dict(open=1., close=2., high=2., low=1., volume_base=3.))
        req = dict(asset="BTC", venue="binance", timeframe="1h", as_of_ms=self.now, candles=[bar])
        payload = self.packet(await self.client.post("/v3/chart/overlay", json=req))
        self.assertEqual(payload["candles"][0]["source_id"], "test-only")
        self.assertEqual(payload["last_close_ms"], end)
        self.assertIsNone(payload["regime"])
        self.assertIs(payload["execution_authorized"], False)
        for invalid in (req | {"as_of_ms": self.now+60000}, req | {"asset": "ETH"}):
            self.assertEqual((await self.client.post("/v3/chart/overlay", json=invalid)).status_code, 422)

    async def test_helix(self):
        rng = random.Random(719)
        samples = [dict(decision_ms=i*100, features_available_ms=i*100-1, label_available_ms=i*100+50,
                        net_returns=[rng.uniform(-.01,.01) for _ in range(4)]) for i in range(1,65)]
        req = dict(dataset_id="TEST-ONLY", axes={"a":[1.,2.],"b":[1.,2.]}, samples=samples, as_of_ms=6450,
                   train=32, test=8, embargo_ms=0, blocks=4, independent_trials=4)
        data = self.packet(await self.client.post("/v3/helix", json=req))
        self.assertEqual(data["oos_count"], 32)
        self.assertIs(data["execution_authorized"], False)
        self.assertIn("SHORT_SAMPLE", data["reasons"])
        self.assertTrue(all(f["last_label_ms"] < samples[f["test_start"]]["decision_ms"] for f in data["folds"]))
        samples[0]["features_available_ms"] = 101
        self.assertEqual((await self.client.post("/v3/helix", json=req)).status_code, 422)

    async def test_replay_requires_risk_state(self):
        url = "/v3/replay/sleeves/"
        res = await self.client.get(url + "a"*64, params={"as_of_ms":self.now})
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json()["reason"], "MISSING_RISK_STATE")
        self.assertIs(res.json()["execution_authorized"], False)
        self.assertEqual((await self.client.get(url+"bad",params={"as_of_ms":self.now})).status_code,422)

    async def test_guard(self):
        client = self.client
        self.assertEqual((await client.get("/v3/health")).status_code,503)
        self.assertEqual((await client.post("/v3/atlas",headers={"authorization":"bad"},content=b"{")).status_code,403)
        self.assertEqual((await client.post("/v3/atlas",content=b"{}")).status_code,415)
        self.assertEqual((await client.post("/v3/atlas",json={},headers={"content-length":"20000000"})).status_code,413)
        self.assertEqual((await client.delete("/v3/risk")).status_code,405)
        with patch.dict(os.environ, EXECUTION_AUTHORIZED="true"):
            self.assertEqual((await client.post("/v3/atlas",json={})).status_code,503)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=InternalGuard(api.app,1)),
                                    base_url="http://test",headers=client.headers) as c:
            self.assertEqual((await c.post("/v3/risk",json={})).status_code,422)
            self.assertEqual((await c.post("/v3/risk",json={})).status_code,429)

    async def test_macro_receipts(self):
        row = dict(provider="fred", series="DGS10", unit="PERCENT", received_ms=str(self.now),
                   period_ms=str(self.now-3600000), status="LIVE", value=4., reason="")
        def fred(rows, now):
            return next(r for r in project_receipts(rows,now) if r["provider"]=="fred")
        self.assertEqual(fred([row],self.now)["value"],4.)
        self.assertIsNone(fred([row],self.now+1300000)["value"])
        self.assertEqual(fred([row,row|{"value":5.}],self.now)["reason"],"AMBIGUOUS_RECEIPT")
        with self.assertRaises(ValueError):
            fred([row], self.now-1)
