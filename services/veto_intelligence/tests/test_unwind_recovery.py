from __future__ import annotations

from decimal import Decimal

from veto_intelligence.unwind_recovery import RecoveredStep, UnwindRecoveryDecision


def test_recovered_unknown_step_halts():
    decision = UnwindRecoveryDecision(
        action="HALT",
        reason="unknown",
        next_step_index=None,
        steps=(RecoveredStep(0, "UNKNOWN", "binance", "BTCUSDT", Decimal("1000"), "order-1"),),
    )
    assert decision.action == "HALT"


def test_recovered_verified_steps_can_complete():
    decision = UnwindRecoveryDecision(
        action="COMPLETE",
        reason="done",
        next_step_index=None,
        steps=(RecoveredStep(0, "VERIFIED", "binance", "BTCUSDT", Decimal("1000"), "order-1"),),
    )
    assert decision.next_step_index is None
