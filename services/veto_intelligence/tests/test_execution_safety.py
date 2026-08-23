import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.assisted_execution import (
    ExecutionApproval,
    deterministic_approval_id,
    permission_from_approval,
)
from veto_intelligence.exchange_adapter import (
    ExecutionMode,
    ExecutionPermission,
    require_execution_permission,
)
from veto_intelligence.execution_recovery import (
    RecoveryAction,
    RecoveryState,
    evaluate_recovery,
)
from veto_intelligence.protective_orders import (
    build_protective_orders,
    validate_protective_coverage,
)
from veto_intelligence.trading_bot import (
    BotAccountState,
    BotAction,
    BotDecisionInput,
    BotMarketState,
    TradeSide,
    build_trade_plan,
)


class ExecutionSafetyTests(unittest.TestCase):
    def plan(self):
        return build_trade_plan(
            BotDecisionInput(
                decision=BotAction.ENTER,
                side=TradeSide.LONG,
                confidence=0.8,
            ),
            BotMarketState(
                price=100_000.0,
                atr=2_000.0,
                volatility_pct=0.025,
                data_quality_score=95.0,
                venue_health_score=95.0,
                execution_cost_bps=5.0,
                fill_ratio=1.0,
                event_wait_required=False,
                regime_alignment=0.85,
            ),
            BotAccountState(
                equity_usd=100_000.0,
                daily_pnl_usd=0.0,
                peak_equity_usd=100_000.0,
                gross_notional_usd=0.0,
            ),
        )

    def test_assisted_execution_requires_active_approval(self):
        now = datetime.now(timezone.utc)
        approval_id = deterministic_approval_id(
            decision_id="d1", user_id="u1", approved_at=now
        )
        approval = ExecutionApproval(
            approval_id=approval_id,
            decision_id="d1",
            user_id="u1",
            approved_notional_usd=12_000.0,
            approved_at=now,
            expires_at=now + timedelta(minutes=10),
        )
        permission = permission_from_approval(approval, now=now + timedelta(minutes=1))
        require_execution_permission(permission, requested_notional_usd=10_000.0)
        self.assertEqual(permission.mode, ExecutionMode.ASSISTED)

    def test_assisted_execution_rejects_notional_above_approval(self):
        permission = ExecutionPermission(
            ExecutionMode.ASSISTED,
            True,
            approval_id="appr_x",
            maximum_notional_usd=5_000.0,
        )
        with self.assertRaises(PermissionError):
            require_execution_permission(permission, requested_notional_usd=10_000.0)

    def test_protective_orders_cover_position_and_are_reduce_only(self):
        protective = build_protective_orders(
            symbol="BTCUSDT",
            plan=self.plan(),
            filled_quantity=0.1,
            decision_id="d1",
        )
        valid, reasons = validate_protective_coverage(protective, open_quantity=0.1)
        self.assertTrue(valid)
        self.assertEqual(reasons, ())
        self.assertTrue(protective.stop.reduce_only)
        self.assertAlmostEqual(sum(row.quantity for row in protective.targets), 0.1)

    def test_recovery_halts_on_position_drift(self):
        directive = evaluate_recovery(
            RecoveryState(
                local_active_orders=2,
                exchange_active_orders=2,
                unresolved_incidents=0,
                position_drift_detected=True,
                protective_stop_present=True,
                data_quality_score=95.0,
                venue_health_score=95.0,
            )
        )
        self.assertEqual(directive.action, RecoveryAction.HALT_EXECUTION)
        self.assertFalse(directive.allow_new_entries)

    def test_recovery_blocks_unprotected_exposure(self):
        directive = evaluate_recovery(
            RecoveryState(
                local_active_orders=1,
                exchange_active_orders=1,
                unresolved_incidents=0,
                position_drift_detected=False,
                protective_stop_present=False,
                data_quality_score=95.0,
                venue_health_score=95.0,
            )
        )
        self.assertEqual(directive.action, RecoveryAction.CANCEL_UNPROTECTED)
        self.assertFalse(directive.allow_new_entries)


if __name__ == "__main__":
    unittest.main()
