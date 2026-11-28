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


if __name__ == "__main__":
    unittest.main()
