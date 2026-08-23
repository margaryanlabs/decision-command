import unittest

from veto_intelligence.bybit_v5_execution import (
    BybitConfig,
    BybitCredentialMaterial,
    BybitV5ExecutionAdapter,
    build_bybit_order_body,
    parse_bybit_order,
    parse_bybit_position,
    sign_bybit_hmac,
)
from veto_intelligence.exchange_adapter import ExchangeOrderRequest, ExchangeOrderType
from veto_intelligence.trading_bot import TradeSide


class Resolver:
    def resolve(self, credential_ref):
        self.ref = credential_ref
        return BybitCredentialMaterial("api-key", "api-secret")


class Transport:
    def __init__(self):
        self.calls = []

    def request(self, *, method, path, headers, query=None, body=None):
        self.calls.append((method, path, headers, query, body))
        if path == "/v5/order/create":
            return {"retCode": 0, "retMsg": "OK", "result": {"orderId": "o1", "orderLinkId": body["orderLinkId"]}}
        if path == "/v5/order/cancel":
            return {"retCode": 0, "retMsg": "OK", "result": {"orderId": "o1", "orderLinkId": body["orderLinkId"]}}
        if path == "/v5/order/realtime":
            return {"retCode": 0, "retMsg": "OK", "result": {"list": [{"orderId":"o1","orderLinkId":"cid","symbol":"BTCUSDT","side":"Buy","orderStatus":"PartiallyFilled","qty":"1","cumExecQty":"0.4","avgPrice":"100000","reduceOnly":False,"updatedTime":"123"}]}}
        if path == "/v5/position/list":
            return {"retCode": 0, "retMsg": "OK", "result": {"list": [{"symbol":"BTCUSDT","side":"Sell","size":"0.5","avgPrice":"100000","unrealisedPnl":"25"}]}}
        if path == "/v5/execution/list":
            return {"retCode": 0, "retMsg": "OK", "result": {"list": [{"execId":"e1"}]}}
        if path == "/v5/order/amend":
            return {"retCode": 0, "retMsg": "OK", "result": {"orderId":"o1","orderLinkId":body["orderLinkId"]}}
        raise AssertionError(path)


class BybitV5ExecutionTests(unittest.TestCase):
    def request(self, **overrides):
        values = dict(
            symbol="BTCUSDT",
            side=TradeSide.LONG,
            order_type=ExchangeOrderType.MARKET,
            quantity=0.25,
            client_order_id="decision-1-entry",
        )
        values.update(overrides)
        return ExchangeOrderRequest(**values)

    def test_mainnet_is_fail_closed_by_default(self):
        config = BybitConfig("cred", testnet=False)
        with self.assertRaises(PermissionError):
            _ = config.base_url

    def test_hmac_signature_is_deterministic(self):
        first = sign_bybit_hmac(api_key="k", api_secret="s", timestamp_ms=1000, recv_window_ms=5000, query={"category":"linear","symbol":"BTCUSDT"})
        second = sign_bybit_hmac(api_key="k", api_secret="s", timestamp_ms=1000, recv_window_ms=5000, query={"symbol":"BTCUSDT","category":"linear"})
        self.assertEqual(first, second)
        self.assertEqual(len(first), 64)

    def test_reduce_only_stop_builds_close_on_trigger(self):
        body = build_bybit_order_body(self.request(side=TradeSide.SHORT, order_type=ExchangeOrderType.STOP_MARKET, reduce_only=True, trigger_price=95000.0))
        self.assertTrue(body["reduceOnly"])
        self.assertTrue(body["closeOnTrigger"])
        self.assertEqual(body["triggerBy"], "MarkPrice")

    def test_order_and_position_parsers_preserve_reconciliation_fields(self):
        order = parse_bybit_order({"orderId":"o1","orderLinkId":"c1","symbol":"BTCUSDT","side":"Buy","orderStatus":"PartiallyFilled","qty":"1","cumExecQty":"0.4","avgPrice":"100000","reduceOnly":False,"updatedTime":"99"})
        self.assertEqual(order.filled_quantity, 0.4)
        self.assertEqual(order.sequence, 99)
        position = parse_bybit_position({"symbol":"BTCUSDT","side":"Sell","size":"0.5","avgPrice":"101000","unrealisedPnl":"20"})
        self.assertEqual(position.signed_quantity, -0.5)

    def test_adapter_uses_testnet_safe_contract(self):
        transport = Transport()
        adapter = BybitV5ExecutionAdapter(transport=transport, credentials=Resolver(), config=BybitConfig("cred"), clock_ms=lambda: 1700000000000)
        ack = adapter.submit_order(self.request())
        self.assertEqual(ack.state, "ACKNOWLEDGED")
        self.assertEqual(ack.exchange_order_id, "o1")
        open_orders = adapter.fetch_open_orders(symbol="BTCUSDT")
        self.assertEqual(open_orders[0].filled_quantity, 0.4)
        positions = adapter.fetch_positions()
        self.assertEqual(positions[0].signed_quantity, -0.5)
        method, path, headers, _, _ = transport.calls[0]
        self.assertEqual(method, "POST")
        self.assertEqual(path, "/v5/order/create")
        self.assertIn("X-BAPI-SIGN", headers)
        self.assertNotIn("api-secret", str(headers))


if __name__ == "__main__":
    unittest.main()
