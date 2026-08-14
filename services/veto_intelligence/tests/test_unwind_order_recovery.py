import asyncio

from veto_intelligence.unwind_order_recovery import recover_order_state


class Adapter:
    async def get_order(self, symbol, client_order_id):
        return {"status": "FILLED", "symbol": symbol, "clientOrderId": client_order_id}


def test_recovery_never_resubmits_and_recognizes_fill():
    recovered = asyncio.run(recover_order_state(adapter=Adapter(), symbol="BTCUSDT", client_order_id="veto-unwind-1"))
    assert recovered.state == "FILLED"


class BrokenAdapter:
    async def get_order(self, symbol, client_order_id):
        raise RuntimeError("timeout")


def test_lookup_failure_is_unknown_fail_closed():
    recovered = asyncio.run(recover_order_state(adapter=BrokenAdapter(), symbol="BTCUSDT", client_order_id="veto-unwind-1"))
    assert recovered.state == "UNKNOWN"
