import unittest
from decimal import Decimal
from veto_research.derivatives import compare, MAX_GAP_MS

NOW=1800000000000


def receipt(source, t, value, identity):
    facts = ({"reported_open_interest":value,"unit":"PROVIDER_REPORTED_QUANTITY"}
             if source=="open_interest" else {"settled_funding_rate":value})
    return {"source":source,"scope":{"instrument":"BTCUSDT","venue":"binance","market":"usdm_perpetual","quote":"USDT"},
            "provider_time_ms":t,"captured_ms":t+100,"evidence_id":identity,"facts":facts,
            "decision":"WAIT","grants_execution_authority":False}


class DerivativesTests(unittest.TestCase):
    def pair(self, source="open_interest", a="100", b="125", gap=60000):
        return receipt(source,NOW-gap,a,"a"*64),receipt(source,NOW,b,"b"*64)

    def test_oi_delta(self):
        r=compare(*self.pair());self.assertEqual(Decimal(r["metrics"]["change_pct"]),25)
        self.assertEqual(r["elapsed_ms"],60000);self.assertFalse(r["positioning_inference"])

    def test_zero_baseline(self):
        r=compare(*self.pair(a="0"));self.assertIsNone(r["metrics"]["change_pct"])
        self.assertEqual(Decimal(r["metrics"]["change_quantity"]),125)

    def test_signed_funding_bps(self):
        r=compare(*self.pair("funding","-0.0001","0.0002",28800000))
        self.assertEqual(Decimal(r["metrics"]["change_bps"]),3)
        self.assertFalse(r["grants_execution_authority"])

    def test_duplicate_reverse_and_gap(self):
        for gap in (0,-1,MAX_GAP_MS["open_interest"]+1):
            with self.assertRaises(ValueError):compare(*self.pair(gap=gap))
        a,b=self.pair();b["evidence_id"]=a["evidence_id"]
        with self.assertRaises(ValueError):compare(a,b)

    def test_scope_and_authority(self):
        a,b=self.pair();b["scope"]["instrument"]="ETHUSDT"
        with self.assertRaises(ValueError):compare(a,b)
        a,b=self.pair();b["grants_execution_authority"]=True
        with self.assertRaises(ValueError):compare(a,b)

    def test_invalid_unit_and_values(self):
        a,b=self.pair();b["facts"]["unit"]="USDT"
        with self.assertRaises(ValueError):compare(a,b)
        for value in ("-1","NaN","Infinity"):
            with self.assertRaises(ValueError):compare(*self.pair(b=value))


if __name__=="__main__":unittest.main()
