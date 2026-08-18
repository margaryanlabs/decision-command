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
from veto_intelligence.trading_bot import TradePlan, TradeSide, BotAction


class ExecutionSafetyTests(unittest.TestCase):
    def plan(self):
        return TradePlan(
            action=BotAction.ENTER,
            side=TradeSide.LONG,
            entry_price=100.0,
            entry_zone_low=99.5,
            entry_zone_high=100.5,
            stop_price=95.0,
            take_profit_1=107.5,
            take_profit_2=111.25,
            take_profit_3=116.25,
            risk_budget_usd=500.0,
            notional_usd=10_000.0,
            quantity=100.0,
            leverage=1.0,
            risk_multiplier=1.0,
            reasons=(),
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
            filled_quantity=100.0,
            decision_id="d1",
        )
        valid, reasons = validate_protective_coverage(protective, open_quantity=100.0)
        self.assertTrue(valid)
        self.assertEqual(reasons, ())
        self.assertTrue(protective.stop.reduce_only)
        self.assertAlmostEqual(sum(row.quantity for row in protective.targets), 100.0)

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
