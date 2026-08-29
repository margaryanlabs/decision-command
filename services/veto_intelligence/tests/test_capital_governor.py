import unittest

from veto_intelligence.capital_governor import (
    CapitalGovernorState,
    CapitalMode,
    bounded_notional,
    evaluate_capital_governor,
)


class CapitalGovernorTests(unittest.TestCase):
    def healthy(self) -> CapitalGovernorState:
        return CapitalGovernorState(
            equity_usd=100_000.0,
            peak_equity_usd=101_000.0,
            session_start_equity_usd=100_000.0,
            daily_pnl_usd=500.0,
            open_risk_usd=500.0,
            consecutive_losses=0,
            system_quality_score=95.0,
        )

    def test_healthy_state_keeps_upstream_ceiling(self):
        directive = evaluate_capital_governor(self.healthy())
        self.assertEqual(directive.mode, CapitalMode.NORMAL)
        self.assertEqual(directive.risk_multiplier, 1.0)
        self.assertEqual(bounded_notional(12_000.0, directive), 12_000.0)

    def test_daily_loss_throttles_capital(self):
        state = CapitalGovernorState(
            equity_usd=98_000.0,
            peak_equity_usd=100_000.0,
            session_start_equity_usd=100_000.0,
            daily_pnl_usd=-1_600.0,
            open_risk_usd=500.0,
            consecutive_losses=1,
            system_quality_score=95.0,
        )
        directive = evaluate_capital_governor(state)
        self.assertEqual(directive.mode, CapitalMode.THROTTLED)
        self.assertLess(directive.risk_multiplier, 1.0)
        self.assertLess(bounded_notional(12_000.0, directive), 12_000.0)

    def test_halt_zeroes_new_entry_authority(self):
        state = CapitalGovernorState(
            equity_usd=97_000.0,
            peak_equity_usd=100_000.0,
            session_start_equity_usd=100_000.0,
            daily_pnl_usd=-2_600.0,
            open_risk_usd=500.0,
            consecutive_losses=1,
            system_quality_score=95.0,
        )
        directive = evaluate_capital_governor(state)
        self.assertEqual(directive.mode, CapitalMode.HALTED)
        self.assertFalse(directive.allow_new_entries)
        self.assertEqual(bounded_notional(12_000.0, directive), 0.0)

    def test_system_quality_is_fail_safe(self):
        state = CapitalGovernorState(
            equity_usd=100_000.0,
            peak_equity_usd=100_000.0,
            session_start_equity_usd=100_000.0,
            daily_pnl_usd=0.0,
            open_risk_usd=0.0,
            consecutive_losses=0,
            system_quality_score=69.9,
        )
        directive = evaluate_capital_governor(state)
        self.assertEqual(directive.mode, CapitalMode.HALTED)
        self.assertIn("SYSTEM_QUALITY_HALT", directive.reason_codes)

    def test_invalid_observation_rejected(self):
        state = CapitalGovernorState(
            equity_usd=0.0,
            peak_equity_usd=100_000.0,
            session_start_equity_usd=100_000.0,
            daily_pnl_usd=0.0,
            open_risk_usd=0.0,
            consecutive_losses=0,
            system_quality_score=95.0,
        )
        with self.assertRaises(ValueError):
            evaluate_capital_governor(state)


if __name__ == "__main__":
    unittest.main()
