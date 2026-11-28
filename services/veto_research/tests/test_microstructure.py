import json
import os
import unittest
from decimal import Decimal
from unittest.mock import Mock, patch
import httpx
from veto_research import microstructure as m

NOW=1800000000000


def book():
    return {"lastUpdateId":1,"bids":[["99.99","2"],["99.5","1"],["98","1"]],
            "asks":[["100.01","1"],["100.5","1"],["102","1"]]}


def project(source,data):
    return m.project(source,"BTCUSDT",json.dumps(data).encode(),NOW,NOW+100)


class MicrostructureTests(unittest.TestCase):
    def test_depth_exact_spread_and_bands(self):
        r=project("depth",book())
        self.assertEqual(r["scope"]["venue"],"binance_us")
        self.assertIsNone(r["provider_time_ms"])
        f=r["facts"]
        self.assertEqual(Decimal(f["spread_bps"]),2)
        self.assertEqual(Decimal(f["bands"][0]["bid_usdt_observed"]),Decimal("199.98"))
        self.assertTrue(f["bands"][0]["boundary_reached_both_sides"])
        self.assertFalse(r["grants_execution_authority"])
        self.assertEqual(m.digest(m.canonical({k:v for k,v in r.items() if k!="evidence_id"})),r["evidence_id"])

    def test_truncated_band_has_no_imbalance(self):
        d=book()
        d["bids"]=d["bids"][:1]
        f=project("depth",d)["facts"]["bands"][0]
        self.assertFalse(f["boundary_reached_both_sides"])
        self.assertIsNone(f["imbalance"])

    def test_reject_crossed_duplicate_invalid_or_empty(self):
        for bids in ([['101','1']],[['99.99','1'],['99.99','2']],[['99','0']],[],[['99',True]]):
            d=book();d["bids"]=bids
            with self.assertRaises(ValueError):
                project("depth",d)

    def test_futures_separate_and_stale_rejected(self):
        oi={"symbol":"BTCUSDT","time":NOW-1000,"openInterest":"123.456"}
        r=project("open_interest",oi)
        self.assertEqual(r["scope"]["market"],"usdm_perpetual")
        self.assertEqual(r["facts"]["reported_open_interest"],"123.456")
        for changes in ({"symbol":"ETHUSDT"},{"time":NOW-61000},{"time":NOW+101}):
            with self.assertRaises(ValueError):
                project("open_interest",{**oi,**changes})

    def test_settled_funding_not_prediction(self):
        row={"symbol":"BTCUSDT","fundingTime":NOW-1000,"fundingRate":"-0.0001","markPrice":"100"}
        self.assertEqual(Decimal(project("funding",[row])["facts"]["settled_funding_pct"]),Decimal("-0.01"))
        for bad in ([{**row,"fundingTime":NOW+1}],[],[row,row]):
            with self.assertRaises(ValueError):
                project("funding",bad)

    def test_capture_gate_and_single_bounded_request(self):
        client=Mock()
        with patch.dict(os.environ,{"VETO_SPOT_DEPTH_SOURCE_APPROVED":"false"}):
            with self.assertRaisesRegex(ValueError,"approval"):
                m.capture(client,"depth","BTCUSDT")
        client.stream.assert_not_called()
        calls=[]
        def handler(request):
            calls.append(request)
            return httpx.Response(200,json=book())
        with patch.dict(os.environ,{"VETO_SPOT_DEPTH_SOURCE_APPROVED":"true"}),httpx.Client(transport=httpx.MockTransport(handler)) as client:
            r,raw=m.capture(client,"depth","BTCUSDT",clock=lambda:NOW)
        self.assertEqual(len(calls),1)
        self.assertEqual(calls[0].url.host,"api.binance.us")
        self.assertEqual(calls[0].url.params["symbol"],"BTCUSDT")
        self.assertEqual(r["raw_sha256"],m.digest(raw))


if __name__=="__main__":
    unittest.main()
