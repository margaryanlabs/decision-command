import unittest
from datetime import datetime,timezone
from decimal import Decimal
from veto_intelligence.research_h024_quote_capture import parse_order_book,VENUES,SYMBOLS

NOW=1791670100000

class H024BookTests(unittest.TestCase):
    def test_binance_live_spread(self):
        body={"T":NOW-1000,"E":NOW-900,"lastUpdateId":1,
              "bids":[["100","2"]],"asks":[["100.1","3"]]}
        q=parse_order_book("BINANCE_USDM","BTC",body,now_ms=NOW)
        self.assertEqual(q["bid_price"],Decimal("100"))
        self.assertEqual(q["ask_price"],Decimal("100.1"))
        self.assertEqual(q["provider_symbol"],"BTCUSDT")
        self.assertGreater(q["spread_bps"],Decimal("0"))
    def test_hyperliquid_price_and_clock(self):
        body={"coin":"SOL","time":NOW-900,"levels":[
            [{"px":"100","sz":"2","n":2}],[{"px":"100.25","sz":"4","n":1}]]}
        q=parse_order_book("HYPERLIQUID","SOL",body,now_ms=NOW)
        self.assertEqual(q["venue"],"HYPERLIQUID")
        self.assertEqual(q["ask_quantity"],Decimal("4"))
    def test_fail_closed_stale_crossed_missing_and_wrong_source(self):
        good={"T":NOW-1000,"bids":[["100","2"]],"asks":[["101","3"]]}
        cases=[
          ("BINANCE_USDM","BTC",{**good,"T":NOW-18000}),
          ("BINANCE_USDM","BTC",{**good,"bids":[["105","3"]]}),
          ("BINANCE_USDM","BTC",{**good,"asks":[]}),
          ("BINANCE_USDM","DOGE",good),
          ("UNKNOWN","BTC",good),
          ("BINANCE_USDM","BTC",{**good,"bids":[["NaN","4"]]}),
        ]
        for venue,symbol,payload in cases:
            with self.subTest(venue=venue,symbol=symbol,payload=str(payload)[:80]):
                with self.assertRaises(ValueError):
                    parse_order_book(venue,symbol,payload,now_ms=NOW)

if __name__=="__main__":
    unittest.main()
