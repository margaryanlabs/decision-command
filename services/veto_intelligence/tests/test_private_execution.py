from decimal import Decimal

import pytest

from veto_intelligence.paper_runner import PaperSignal, admit_paper_signal
from veto_intelligence.protective_orders import ProtectionState, assert_protection_after_fill, build_venue_protection_plan


def test_unprotected_filled_position_requires_flatten():
    with pytest.raises(PermissionError):
        assert_protection_after_fill(ProtectionState(True, False, True, Decimal("0.01")))


def test_flat_position_does_not_require_protection():
    assert_protection_after_fill(ProtectionState(False, False, False, Decimal("0")))


def test_bybit_marks_native_entry_protection():
    plan = build_venue_protection_plan(exchange="bybit", entry_side="BUY", quantity=Decimal("1"), stop_price=Decimal("99"), take_profit_price=Decimal("103"))
    assert plan.native_entry_protection is True
    assert plan.exit_side == "SELL"


def test_paper_gate_rejects_edge_destroyed_by_costs():
    signal = PaperSignal(
        symbol="BTCUSDT", side="BUY", entry_price=Decimal("100"), stop_price=Decimal("99"), take_profit_price=Decimal("103"), quantity=Decimal("1"),
        expected_move_bps=Decimal("10"), spread_bps=Decimal("2"), slippage_bps=Decimal("2"), funding_bps=Decimal("1"), maker_fee_bps=Decimal("1"), taker_fee_bps=Decimal("2"),
    )
    result = admit_paper_signal(signal, min_net_edge_bps=Decimal("3"))
    assert result.allowed is False
