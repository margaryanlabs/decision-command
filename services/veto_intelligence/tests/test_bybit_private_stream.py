import unittest

from veto_intelligence.bybit_private_stream import (
    BybitPrivateSession,
    BybitPrivateSessionState,
    apply_bybit_order_row,
    build_bybit_ws_auth_frame,
    build_bybit_ws_subscribe_frame,
    handle_control_message,
    handle_disconnect,
    ingest_bybit_private_message,
    session_is_stale,
    sign_bybit_ws_auth,
)
from veto_intelligence.order_lifecycle import OrderLifecycle, OrderState


class BybitPrivateStreamTests(unittest.TestCase):
    def test_auth_signature_matches_get_realtime_contract(self):
        signature = sign_bybit_ws_auth(api_secret="secret", expires_ms=1_700_000_000_000)
        self.assertEqual(len(signature), 64)
        frame = build_bybit_ws_auth_frame(
            api_key="key",
            api_secret="secret",
            expires_ms=1_700_000_000_000,
        )
        self.assertEqual(frame["op"], "auth")
        self.assertEqual(frame["args"][0], "key")
        self.assertEqual(frame["args"][2], signature)

    def test_subscription_uses_category_specific_topics(self):
        frame = build_bybit_ws_subscribe_frame(category="linear")
        self.assertEqual(frame["op"], "subscribe")
        self.assertEqual(
            frame["args"],
            ["order.linear", "execution.linear", "position.linear"],
        )

    def test_session_requires_auth_then_subscription_before_live(self):
        session = BybitPrivateSession(state=BybitPrivateSessionState.AUTHENTICATING)
        session = handle_control_message(
            session,
            {"op": "auth", "success": True},
            now_ms=1000,
        )
        self.assertEqual(session.state, BybitPrivateSessionState.SUBSCRIBING)
        self.assertTrue(session.authenticated)
        session = handle_control_message(
            session,
            {"op": "subscribe", "success": True},
            now_ms=1100,
        )
        self.assertEqual(session.state, BybitPrivateSessionState.LIVE)
        self.assertTrue(session.subscribed)

    def test_auth_failure_halts_session(self):
        session = BybitPrivateSession(state=BybitPrivateSessionState.AUTHENTICATING)
        failed = handle_control_message(
            session,
            {"op": "auth", "success": False, "ret_msg": "bad signature"},
            now_ms=1000,
        )
        self.assertEqual(failed.state, BybitPrivateSessionState.HALTED)
        self.assertFalse(failed.authenticated)

    def test_repeated_disconnects_eventually_halt(self):
        session = BybitPrivateSession(state=BybitPrivateSessionState.LIVE)
        for _ in range(3):
            session = handle_disconnect(session, reason="socket closed", maximum_reconnects=2)
        self.assertEqual(session.state, BybitPrivateSessionState.HALTED)

    def test_stale_detection_fails_closed(self):
        session = BybitPrivateSession(
            state=BybitPrivateSessionState.LIVE,
            authenticated=True,
            subscribed=True,
            last_message_ms=1000,
        )
        self.assertFalse(session_is_stale(session, now_ms=10_000, stale_after_ms=15_000))
        self.assertTrue(session_is_stale(session, now_ms=20_001, stale_after_ms=15_000))

    def test_order_topic_applies_cumulative_partial_fill_once(self):
        order = OrderLifecycle(
            order_id="local-1",
            client_order_id="decision-1-entry",
            requested_quantity=2.0,
        )
        row = {
            "orderId": "exchange-1",
            "orderLinkId": "decision-1-entry",
            "symbol": "BTCUSDT",
            "side": "Buy",
            "orderStatus": "PartiallyFilled",
            "qty": "2",
            "cumExecQty": "0.5",
            "avgPrice": "100000",
            "reduceOnly": False,
            "updatedTime": "2000",
        }
        updated = apply_bybit_order_row(order, row)
        self.assertEqual(updated.state, OrderState.PARTIALLY_FILLED)
        self.assertEqual(updated.filled_quantity, 0.5)
        second = apply_bybit_order_row(updated, row)
        self.assertEqual(second.filled_quantity, 0.5)

    def test_execution_stream_deduplicates_exec_id(self):
        seen = set()
        message = {
            "topic": "execution.linear",
            "data": [
                {
                    "execId": "exec-1",
                    "orderId": "order-1",
                    "orderLinkId": "decision-1-entry",
                    "symbol": "BTCUSDT",
                    "side": "Buy",
                    "execPrice": "100000",
                    "execQty": "0.1",
                    "execFee": "1.5",
                    "execTime": "3000",
                    "isMaker": False,
                }
            ],
        }
        first = ingest_bybit_private_message(
            message,
            orders_by_client_id={},
            seen_execution_ids=seen,
        )
        second = ingest_bybit_private_message(
            message,
            orders_by_client_id={},
            seen_execution_ids=seen,
        )
        self.assertEqual(len(first.fills), 1)
        self.assertEqual(len(second.fills), 0)
        self.assertEqual(second.duplicate_or_unknown_rows, 1)


if __name__ == "__main__":
    unittest.main()
