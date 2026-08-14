from __future__ import annotations

import asyncio
from decimal import Decimal

import pytest

from veto_intelligence.execution import (
    ExecutionCredentials,
    ExecutionEngine,
    ExecutionGate,
    OrderIntent,
    PaperAdapter,
)


def allow_gate(**overrides):
    values = dict(
        decision="ENTER_LONG",
        firewall_state="ALLOW",
        proof_eligible=True,
        market_fresh=True,
        account_fresh=True,
        venue_healthy=True,
        daily_loss_limit_breached=False,
        consecutive_loss_limit_breached=False,
        max_leverage=20,
    )
    values.update(overrides)
    return ExecutionGate(**values)


def intent(**overrides):
    values = dict(
        symbol="BTCUSDT",
        side="BUY",
        order_type="MARKET",
        quantity=Decimal("0.001"),
        leverage=5,
        stop_loss=Decimal("99000"),
        take_profit=Decimal("103000"),
        client_order_id="veto-test-order-1",
    )
    values.update(overrides)
    return OrderIntent(**values)


def test_live_credentials_fail_when_withdrawal_is_enabled():
    credentials = ExecutionCredentials(
        api_key="key",
        api_secret="secret",
        trade_enabled=True,
        withdrawals_enabled=True,
        ip_restricted=True,
        testnet=False,
    )
    with pytest.raises(PermissionError, match="withdrawal"):
        credentials.assert_live_safe()


def test_live_credentials_require_ip_restriction():
    credentials = ExecutionCredentials(
        api_key="key",
        api_secret="secret",
        trade_enabled=True,
        withdrawals_enabled=False,
        ip_restricted=False,
        testnet=False,
    )
    with pytest.raises(PermissionError, match="IP-restricted"):
        credentials.assert_live_safe()


def test_gate_blocks_stale_market():
    with pytest.raises(PermissionError, match="stale"):
        allow_gate(market_fresh=False).assert_can_submit(intent(), "PAPER")


def test_gate_blocks_daily_circuit_breaker():
    with pytest.raises(PermissionError, match="circuit breaker"):
        allow_gate(daily_loss_limit_breached=True).assert_can_submit(intent(), "SHADOW")


def test_gate_blocks_live_without_proof_edge():
    with pytest.raises(PermissionError, match="proof-of-edge"):
        allow_gate(proof_eligible=False).assert_can_submit(intent(), "LIVE")


def test_gate_blocks_leverage_above_governor():
    with pytest.raises(PermissionError, match="exceeds governor"):
        allow_gate(max_leverage=10).assert_can_submit(intent(leverage=11), "PAPER")


def test_paper_engine_is_idempotent_by_client_order_id():
    async def run():
        adapter = PaperAdapter(fill_delay_ms=0)
        engine = ExecutionEngine(adapter, "PAPER")
        order = intent()
        first = await engine.submit(order, allow_gate())
        second = await engine.submit(order, allow_gate())
        assert first.status == "FILLED"
        assert second.status == "FILLED"
        assert len(adapter.orders) == 1

    asyncio.run(run())
