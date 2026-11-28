import sys
from pathlib import Path
import unittest
from unittest.mock import Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from veto_research import chart_integration as c
from test_market_brief import brief,BASE,STEP

HOUR=BASE+80*STEP
NOW=HOUR+1000
def req(**kw):
    return {"version":c.VERSION,"request_id":"chart-1","venue":"binance_us","market_type":"spot",
            "instrument":"BTCUSDT","base":"BTC","quote":"USDT","timeframe":"1h",
            "anchor_close_ms":HOUR,"replay":False,"intent":"EXACT",**kw}

def observation():
    return {"brief":brief(),"artifact_id":"a"*64,"available_ms":HOUR+200,"fresh":True}

class ChartIntegrationTests(unittest.TestCase):
    def test_exact_and_no_authority(self):
        out=c.build(req(),NOW,lambda *_:observation())
        self.assertEqual(out["status"],"EXACT_CONTEXT")
        self.assertEqual(out["market"]["facts"]["close"],180)
        self.assertFalse(out["can_overlay"])
        self.assertFalse(out["can_create_watch"])
        self.assertFalse(out["grants_execution_authority"])

    def test_scope_mismatch_never_reads(self):
        read=Mock()
        for r in (req(venue="binance"),req(venue="hyperliquid",market_type="perp",instrument="BTC",quote="USD"),
                  req(timeframe="15m"),req(instrument="ETHUSDT"),req(replay=True)):
            self.assertIsNone(c.build(r,NOW,read)["evidence"])
        read.assert_not_called()

    def test_explicit_reference_no_levels(self):
        r=req(venue="hyperliquid",market_type="perp",instrument="BTC",quote="USD",intent="REFERENCE")
        out=c.build(r,NOW,lambda *_:observation())
        self.assertEqual(out["status"],"REFERENCE_ONLY")
        self.assertEqual(out["evidence"]["scope"]["venue"],"binance_us")
        self.assertNotIn("hypothesis",out)
        self.assertNotIn("market",out)
        self.assertNotIn("close",out["reference"])

    def test_reference_rejects_hip3_or_alias(self):
        read=Mock()
        r=req(venue="hyperliquid",market_type="perp",instrument="xyz:BTC",quote="USD",intent="REFERENCE")
        self.assertEqual(c.build(r,NOW,read)["status"],"UNSUPPORTED_CONTEXT")
        read.assert_not_called()

    def test_future_old_and_newer_evidence(self):
        read=Mock()
        for t in (NOW+1,NOW-2*STEP):
            self.assertEqual(c.build(req(anchor_close_ms=t),NOW,read)["status"],"STALE_OR_FUTURE_ANCHOR")
        read.assert_not_called()
        r=req(anchor_close_ms=HOUR-STEP)
        self.assertEqual(c.build(r,NOW,lambda *_:observation())["status"],"EVIDENCE_SCOPE_OR_TIME_MISMATCH")

    def test_invalid_projection_fails_closed(self):
        for mutation in ("missing_facts","nan","bad_hash","bad_alignment","truthy_fresh"):
            o=observation()
            if mutation=="missing_facts":
                del o["brief"]["facts"]
            elif mutation=="nan":
                o["brief"]["facts"]["return_1h_pct"]=float("nan")
            elif mutation=="bad_hash":
                o["artifact_id"]="invalid"
            elif mutation=="bad_alignment":
                o["brief"]["timeframe_alignment"]="UNKNOWN"
            else:
                o["fresh"]="true"
            with self.subTest(mutation=mutation):
                result=c.build(req(),NOW,lambda *_:o)
                self.assertIn(result["status"],("EVIDENCE_UNAVAILABLE","EVIDENCE_SCOPE_OR_TIME_MISMATCH"))
                self.assertIsNone(result["evidence"])
                self.assertNotIn("market",result)
                self.assertEqual(result["decision"],"WAIT")

    def test_unsupported_intent_never_reads(self):
        read=Mock()
        self.assertEqual(c.build(req(intent="UNKNOWN"),NOW,read)["status"],"UNSUPPORTED_CONTEXT")
        read.assert_not_called()

    def test_missing_and_corrupt_fail_closed(self):
        self.assertEqual(c.build(req(),NOW,lambda *_:None)["status"],"NO_VERIFIED_OBSERVATION")
        self.assertEqual(c.build(req(),NOW,Mock(side_effect=ValueError))["status"],"EVIDENCE_UNAVAILABLE")
        o=observation()
        o["fresh"]=False
        self.assertEqual(c.build(req(),NOW,lambda *_:o)["status"],"EVIDENCE_SCOPE_OR_TIME_MISMATCH")

if __name__=="__main__":
    unittest.main()
