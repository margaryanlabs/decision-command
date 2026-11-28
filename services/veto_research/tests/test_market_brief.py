import json
import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from unittest.mock import Mock

from veto_research.market_brief import analyze, compare, STEP, SYMBOLS, run
from veto_research.market import digest

BASE = 1_800_000_000_000 // (4*STEP) * (4*STEP)


def fixture(n=80, offset=0):
    rows = []
    for i in range(n):
        t = BASE+(i+offset)*STEP
        price = 100+i+offset
        rows.append([t,str(price),str(price+2),str(price-1),str(price+1),"10",t+STEP-1,"0",0,"0","0","0"])
    return rows


def brief(rows=None, symbol="BTCUSDT", cutoff=None):
    rows = fixture() if rows is None else rows
    cutoff = BASE+80*STEP if cutoff is None else cutoff
    return analyze(symbol,json.dumps(rows).encode(),cutoff,cutoff+100)


class MarketBriefTests(unittest.TestCase):
    def test_all_three_symbols(self):
        for symbol in SYMBOLS:
            b = brief(symbol=symbol)
            self.assertEqual(b["context"]["instrument"], symbol)
            self.assertEqual(b["mode"], "RULE_BASED")
            self.assertEqual(b["decision"], "WAIT")
            self.assertAlmostEqual(b["facts"]["return_24h_pct"], 100*(180/156-1))
            self.assertEqual(b["timeframe_alignment"], "ALIGNED")
            self.assertEqual(b["evidence"]["quality"], "VALIDATED_CLOSED_CONTIGUOUS")

    def test_unfinished_candle_excluded(self):
        b = brief(fixture(81))
        self.assertEqual(b["facts"]["close"], 180)
        self.assertEqual(b["evidence"]["bar_count"], 80)

    def test_stale_gap_duplicate_future_and_nan_rejected(self):
        for rows in [fixture(79), fixture()[:30]+fixture()[31:], fixture()+[fixture()[0]], fixture(82)]:
            with self.subTest(size=len(rows)), self.assertRaises(ValueError):
                brief(rows)
        rows = fixture()
        rows[10][4] = "nan"
        with self.assertRaises(ValueError):
            brief(rows)

    def test_unknown_symbol(self):
        with self.assertRaises(ValueError):
            brief(symbol="DOGEUSDT")

    def test_compare_and_scope(self):
        first = brief()
        later = brief(fixture(offset=1),cutoff=BASE+81*STEP)
        self.assertEqual(compare(first,None)["status"], "NO_PREVIOUS_OBSERVATION")
        self.assertEqual(compare(later,first)["status"], "COMPARED")
        with self.assertRaises(ValueError):
            compare(first,later)
        with self.assertRaises(ValueError):
            compare(brief(fixture(offset=1),symbol="SOLUSDT",cutoff=BASE+81*STEP),first)

    def test_comparison_cannot_confirm_across_gap_or_before_publication(self):
        first=brief()
        # A deliberately synthetic price breach, not a provider receipt.
        gap=brief(fixture(offset=2),cutoff=BASE+82*STEP)
        gap["facts"]["close"]=999
        self.assertEqual(compare(gap,first)["hypothesis_observation"],"INCONCLUSIVE_GAP")
        next_brief=brief(fixture(offset=1),cutoff=BASE+81*STEP)
        next_brief["facts"]["close"]=999
        self.assertEqual(compare(next_brief,first,previous_available_ms=BASE+81*STEP)["hypothesis_observation"],"INCONCLUSIVE_GAP")
        self.assertEqual(compare(next_brief,first)["hypothesis_observation"],"CONFIRMED_CONDITION_AT_OBSERVATION")
        with self.assertRaises(ValueError):
            compare(next_brief,first,previous_available_ms=BASE+80*STEP-1)

    def test_storage_and_transport(self):
        import httpx
        raw = json.dumps(fixture()).encode()
        def handler(request):
            self.assertEqual(request.url.host,"api.binance.us")
            self.assertEqual(request.url.params["symbol"],"SOLUSDT")
            return httpx.Response(200,content=raw)
        store = Mock()
        store.put.side_effect = digest
        with httpx.Client(transport=httpx.MockTransport(handler)) as client:
            b=run("SOLUSDT",client=client,objects=store,clock=lambda: BASE+80*STEP)
        self.assertEqual(store.put.call_count,2)
        self.assertEqual(b["evidence"]["raw_sha256"],digest(raw))
        self.assertEqual(b["observability"]["llm_calls"],0)
        self.assertIn("artifact_id",b)

    def test_two_observations_use_real_local_immutable_storage(self):
        import httpx
        from tempfile import TemporaryDirectory
        from veto_research.objects import FilesystemObjects
        with TemporaryDirectory() as directory:
            store = FilesystemObjects(directory)
            def transport(rows):
                return httpx.MockTransport(lambda request: httpx.Response(
                    200,content=json.dumps(rows).encode()))
            with httpx.Client(transport=transport(fixture())) as client:
                first=run("ETHUSDT",client=client,objects=store,clock=lambda: BASE+80*STEP)
            with httpx.Client(transport=transport(fixture(offset=1))) as client:
                second=run("ETHUSDT",client=client,objects=store,
                           previous_id=first["artifact_id"],clock=lambda: BASE+81*STEP)
            self.assertEqual(second["evolution"]["status"],"COMPARED")
            self.assertEqual(second["evolution"]["previous_evidence_id"],first["evidence"]["id"])
            self.assertEqual(second["evolution"]["elapsed_ms"],STEP)
            for result in (first,second):
                self.assertEqual(digest(store.get(result["artifact_id"])),result["artifact_id"])
                self.assertEqual(digest(store.get(result["evidence"]["raw_sha256"])),result["evidence"]["raw_sha256"])
            self.assertEqual(second["observability"]["training_runs"],0)

    def test_rehashed_prior_facts_cannot_change_memory(self):
        import httpx
        from tempfile import TemporaryDirectory
        from veto_research.objects import FilesystemObjects
        from veto_research.market import canonical
        with TemporaryDirectory() as directory:
            store=FilesystemObjects(directory)
            raw=json.dumps(fixture()).encode()
            store.put(raw)
            prior=brief()
            prior["facts"]["close"]=999
            artifact=store.put(canonical(prior))
            transport=httpx.MockTransport(lambda request:httpx.Response(200,content=json.dumps(fixture(offset=1)).encode()))
            with httpx.Client(transport=transport) as client:
                with self.assertRaisesRegex(ValueError,"computation mismatch"):
                    run("BTCUSDT",client=client,objects=store,previous_id=artifact,clock=lambda:BASE+81*STEP)

    def test_private_api_requires_auth_approval_and_quota(self):
        import os
        from contextlib import contextmanager
        from unittest.mock import patch
        from uuid import uuid4
        from fastapi.testclient import TestClient
        from veto_research import api
        token = "x"*48
        actor = uuid4()
        headers = {"Authorization": "Bearer "+token, "X-Veto-Actor": str(actor)}
        url = "/v1/market-brief?symbol=SOLUSDT"
        @contextmanager
        def session(requested_actor):
            self.assertEqual(requested_actor,actor)
            yield object()
        with patch.dict(os.environ, {"VETO_RESEARCH_GATEWAY_TOKEN":token,
                        "VETO_MARKET_BRIEF_SOURCE_APPROVED":"false"}), \
             patch.object(api.db,"session",session), \
             patch.object(api.db,"quota",return_value=False) as quota, \
             patch.object(api.market_brief,"run",return_value={"mode":"RULE_BASED"}) as call, \
             TestClient(api.app) as client:
            self.assertEqual(client.get(url).status_code,404)
            self.assertEqual(client.get(url,headers=headers).status_code,503)
            quota.assert_not_called()
            os.environ["VETO_MARKET_BRIEF_SOURCE_APPROVED"]="true"
            self.assertEqual(client.get(url,headers=headers).status_code,429)
            call.assert_not_called()
            quota.return_value=True
            self.assertEqual(client.get("/v1/market-brief?symbol=DOGEUSDT",headers=headers).status_code,422)
            self.assertEqual(client.get(url,headers=headers).json(),{"mode":"RULE_BASED"})
            self.assertEqual(call.call_count,1)


if __name__ == "__main__":
    unittest.main()
