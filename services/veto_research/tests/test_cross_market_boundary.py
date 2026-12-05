import unittest
from veto_research.cross_market import build, metrics, STEP, SYMBOLS
from test_cross_market import END, closes


class CrossMarketBoundaryTests(unittest.TestCase):
    def row(self, identity, **changes):
        return {"observed_ms": END, "available_ms": END+1,
                "evidence_id": identity, "closes": closes(), **changes}

    def test_duplicate_peer_receipts_quarantine_both_without_order_bias(self):
        for anchor in SYMBOLS:
            peers = [symbol for symbol in SYMBOLS if symbol != anchor]
            for order in (peers, peers[::-1]):
                with self.subTest(anchor=anchor, order=order):
                    rows = {anchor: self.row("a")}
                    rows.update({peer: self.row("b") for peer in order})
                    result = build(anchor, END, END+10, rows)
                    self.assertEqual(result["status"], "UNAVAILABLE")
                    self.assertEqual(result["pairs"], [])
                    self.assertEqual(set(result["missing"]), set(peers))

    def test_bad_peer_clock_does_not_hide_independent_pair(self):
        for change in ({"available_ms": float(END+1)}, {"observed_ms": float(END)}):
            rows = {"BTCUSDT": self.row("a"), "ETHUSDT": self.row("b", **change),
                    "SOLUSDT": self.row("c")}
            with self.subTest(change=change):
                result = build("BTCUSDT", END, END+10, rows)
                self.assertEqual(result["status"], "PARTIAL")
                self.assertEqual([p["right"] for p in result["pairs"]], ["SOLUSDT"])

    def test_extreme_return_rounded_to_minus_100_withheld(self):
        a = closes()
        a[END] = 1e-100
        with self.assertRaises(ValueError):
            metrics(a, closes(), END, 24)
        self.assertGreater(metrics(closes(-1), closes(), END, 24)["left_return_pct"], -100)

    def test_distinct_receipts_keep_two_pairs(self):
        rows = {symbol: self.row(str(i)) for i, symbol in enumerate(SYMBOLS)}
        result = build("BTCUSDT", END, END+10, rows)
        self.assertEqual(result["status"], "READY")
        self.assertEqual(len(result["pairs"]), 2)
        self.assertFalse(result["grants_execution_authority"])
