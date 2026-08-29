import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from veto_intelligence.admission import AdmissionResult
from veto_intelligence.algorithmic_bot import StrategyContract, plan_algorithmic_order
from veto_intelligence.bot_control import BotMode
from veto_intelligence.capital_allocation import CapitalAllocation
from veto_intelligence.derivatives_policy import (
    AGGRESSIVE_DERIVATIVES,
    STANDARD_DERIVATIVES,
    InstrumentMode,
    MarginMode,
    estimated_liquidation_buffer_pct,
    load_derivatives_policy,
    required_initial_margin_usd,
    select_venues_for_policy,
    validate_requested_leverage,
)
from veto_intelligence.execution_control import (
    ExecutionDecision,
    ExecutionIntent,
    ExecutionMode,
    ExecutionPolicy,
    evaluate_execution_intent,
)
from veto_intelligence.execution_router import ExecutionPlan, ExecutionSlice
from veto_intelligence.trading_profile import TradingRiskProfile
from veto_intelligence.venue_context import VenueContext


class DerivativesPolicyTests(unittest.TestCase):
    def clean_env(self):
        names = [
            "VETO_TRADING_PROFILE",
            "VETO_INSTRUMENT_MODE",
            "VETO_MARGIN_MODE",
            "VETO_POSITION_MODE",
            "VETO_TARGET_LEVERAGE",
            "VETO_MAX_LEVERAGE",
            "VETO_MIN_LIQUIDATION_BUFFER_PCT",
            "VETO_MAX_ABS_FUNDING_RATE_BPS",
            "VETO_MAX_MARGIN_UTILIZATION_PCT",
            "VETO_ALLOW_CROSS_MARGIN",
        ]
        return patch.dict(os.environ, {name: "" for name in names}, clear=False)

    def test_standard_and_aggressive_derivatives_defaults_are_bounded(self):
        self.assertEqual(STANDARD_DERIVATIVES.instrument_mode, InstrumentMode.PERPETUAL)
        self.assertEqual(STANDARD_DERIVATIVES.margin_mode, MarginMode.ISOLATED)
        self.assertEqual(STANDARD_DERIVATIVES.target_leverage, 3.0)
        self.assertEqual(STANDARD_DERIVATIVES.maximum_leverage, 5.0)
        self.assertEqual(STANDARD_DERIVATIVES.minimum_liquidation_buffer_pct, 15.0)

        self.assertEqual(AGGRESSIVE_DERIVATIVES.target_leverage, 5.0)
        self.assertEqual(AGGRESSIVE_DERIVATIVES.maximum_leverage, 8.0)
        self.assertEqual(AGGRESSIVE_DERIVATIVES.minimum_liquidation_buffer_pct, 10.0)
        self.assertFalse(AGGRESSIVE_DERIVATIVES.allow_cross_margin)

    def test_explicit_cross_margin_requires_separate_opt_in(self):
        with patch.dict(
            os.environ,
            {
                "VETO_MARGIN_MODE": "CROSS",
                "VETO_ALLOW_CROSS_MARGIN": "false",
            },
            clear=False,
        ):
            with self.assertRaisesRegex(RuntimeError, "CROSS margin"):
                load_derivatives_policy(TradingRiskProfile.STANDARD)

        with patch.dict(
            os.environ,
            {
                "VETO_MARGIN_MODE": "CROSS",
                "VETO_ALLOW_CROSS_MARGIN": "true",
            },
            clear=False,
        ):
            policy = load_derivatives_policy(TradingRiskProfile.STANDARD)
            self.assertEqual(policy.margin_mode, MarginMode.CROSS)
            self.assertTrue(policy.allow_cross_margin)

    def test_spot_mode_forces_one_x_and_isolated(self):
        with patch.dict(
            os.environ,
            {
                "VETO_INSTRUMENT_MODE": "SPOT",
                "VETO_TARGET_LEVERAGE": "7",
                "VETO_MAX_LEVERAGE": "12",
                "VETO_MARGIN_MODE": "CROSS",
                "VETO_ALLOW_CROSS_MARGIN": "true",
            },
            clear=False,
        ):
            policy = load_derivatives_policy(TradingRiskProfile.AGGRESSIVE)
            self.assertEqual(policy.instrument_mode, InstrumentMode.SPOT)
            self.assertEqual(policy.target_leverage, 1.0)
            self.assertEqual(policy.maximum_leverage, 1.0)
            self.assertEqual(policy.margin_mode, MarginMode.ISOLATED)
            self.assertFalse(policy.allow_cross_margin)

    def test_hard_twenty_x_ceiling_cannot_be_overridden(self):
        with patch.dict(
            os.environ,
            {"VETO_TARGET_LEVERAGE": "21", "VETO_MAX_LEVERAGE": "25"},
            clear=False,
        ):
            with self.assertRaisesRegex(RuntimeError, "between 1x and 20x"):
                load_derivatives_policy(TradingRiskProfile.AGGRESSIVE)

    def test_perpetual_policy_excludes_spot_and_high_funding(self):
        rows = [
            VenueContext("binance", "BTC", 100, 101, 100.5, 0.0004, 10_000_000),
            VenueContext("bybit", "BTC", 100, 101, 100.5, 0.0012, 10_000_000),
            VenueContext(
                "coinbase", "BTC", 100, 101, 100.5, 0.0, 0,
                market_type="spot", volume_24h_usd=50_000_000,
            ),
        ]
        selected = select_venues_for_policy(rows, STANDARD_DERIVATIVES)
        self.assertEqual([row.venue for row in selected], ["binance"])

    def test_liquidation_and_margin_helpers_are_conservative(self):
        self.assertEqual(required_initial_margin_usd(5_000, 5), 1_000)
        self.assertAlmostEqual(estimated_liquidation_buffer_pct(5), 19.0)
        valid, reasons, buffer = validate_requested_leverage(
            leverage=8,
            policy=STANDARD_DERIVATIVES,
        )
        self.assertFalse(valid)
        self.assertIn("LEVERAGE_ABOVE_SERVER_POLICY", reasons)
        self.assertLess(buffer, STANDARD_DERIVATIVES.minimum_liquidation_buffer_pct)

    def test_final_execution_gate_blocks_excess_leverage(self):
        now = datetime(2026, 8, 29, 4, 0, tzinfo=timezone.utc)
        intent = ExecutionIntent(
            decision_id="d1",
            instrument_id="BTC",
            side="BUY",
            requested_notional_usd=500,
            decision_state="ENTER",
            confidence=90,
            decision_created_at=now - timedelta(seconds=1),
            decision_expires_at=now + timedelta(seconds=30),
            execution_state="EXECUTABLE",
            fill_ratio=1.0,
            execution_cost_bps=4.0,
            portfolio_limit_breached=False,
            leverage=8.0,
        )
        policy = ExecutionPolicy(
            mode=ExecutionMode.PAPER,
            kill_switch=False,
            maximum_order_notional_usd=1_000,
            maximum_daily_notional_usd=5_000,
            minimum_decision_confidence=70,
            maximum_execution_cost_bps=15,
            minimum_fill_ratio=0.99,
            maximum_leverage=5,
            minimum_liquidation_buffer_pct=15,
        )
        result = evaluate_execution_intent(intent, policy, now=now)
        self.assertEqual(result.decision, ExecutionDecision.BLOCK)
        self.assertIn("leverage exceeds server policy maximum", result.reasons)

    def test_legacy_one_x_autonomy_contract_uses_server_target(self):
        admission = AdmissionResult(
            decision="ENTER_LONG",
            direction="LONG",
            score=80,
            confidence=0.8,
            net_edge_bps=12,
            required_edge_bps=6,
            evidence_coverage=100,
            hard_vetoes=[],
            review_reasons=[],
            factors={},
            reevaluate_when=[],
        )
        allocation = CapitalAllocation(
            state="ALLOW",
            maximum_notional_usd=1_000,
            maximum_notional_pct_equity=5,
            binding_constraint="EXECUTION_CAPACITY",
            constraint_limits_usd={"EXECUTION_CAPACITY": 1_000},
            reasons=(),
        )
        execution = ExecutionPlan(
            state="ROUTE",
            requested_notional_usd=1_000,
            routable_notional_usd=1_000,
            weighted_cost_bps=4,
            slices=(ExecutionSlice("binance", 1_000, 4, 0.9),),
            rejected_venues=(),
            reasons=(),
        )
        with patch.dict(os.environ, {"VETO_TRADING_PROFILE": "STANDARD"}, clear=False):
            plan = plan_algorithmic_order(
                mode=BotMode.ALGORITHMIC_PAPER,
                admission=admission,
                allocation=allocation,
                execution=execution,
                reference_price=100,
                strategy=StrategyContract(
                    stop_distance_bps=150,
                    target_r_multiple=2,
                    leverage=1,
                    maximum_notional_usd=1_000,
                ),
            )
        self.assertEqual(plan.state, "READY")
        self.assertEqual(plan.leverage, 3.0)


if __name__ == "__main__":
    unittest.main()
