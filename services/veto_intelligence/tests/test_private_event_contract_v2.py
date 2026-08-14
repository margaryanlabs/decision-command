import unittest
from decimal import Decimal

from veto_intelligence.private_event_normalizer import FillEvent, PositionEvent, PrivateEvent, normalize_binance, normalize_bybit, normalize_okx


class PrivateEventContractV2Tests(unittest.TestCase):
    def test_binance_fill_and_order_are_both_emitted(self):
        rows=list(normalize_binance({"e":"ORDER_TRADE_UPDATE","E":1720000000000,"o":{"s":"BTCUSDT","i":7,"c":"veto-abc","S":"BUY","l":"0.01","L":"60000","t":11,"n":"0.2","N":"USDT","rp":"2.5","m":False,"X":"FILLED"}}))
        self.assertEqual(len(rows),2)
        self.assertIsInstance(rows[0],FillEvent)
        self.assertEqual(rows[0].qty,Decimal("0.01"))
        self.assertIsInstance(rows[1],PrivateEvent)
        self.assertEqual(rows[1].kind,"ORDER")

    def test_bybit_position_has_canonical_side_and_qty(self):
        rows=list(normalize_bybit({"topic":"position","creationTime":1720000000000,"data":[{"symbol":"ETHUSDT","size":"2","side":"Sell","avgPrice":"3000","markPrice":"2995"}]}))
        self.assertEqual(len(rows),1)
        self.assertIsInstance(rows[0],PositionEvent)
        self.assertEqual(rows[0].side,"SHORT")
        self.assertEqual(rows[0].qty,Decimal("2"))

    def test_okx_order_fill_preserves_client_identity(self):
        rows=list(normalize_okx({"arg":{"channel":"orders"},"data":[{"instId":"BTC-USDT-SWAP","ordId":"99","clOrdId":"veto-xyz","side":"buy","fillSz":"1","fillPx":"60000","tradeId":"123","fillTime":"1720000000000","state":"filled"}]}))
        self.assertIsInstance(rows[0],FillEvent)
        self.assertEqual(rows[0].client_order_id,"veto-xyz")
        self.assertTrue(any(isinstance(x,PrivateEvent) and x.kind=="ORDER" for x in rows))


if __name__ == "__main__":
    unittest.main()
