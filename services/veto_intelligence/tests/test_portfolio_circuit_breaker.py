import unittest

from veto_intelligence.portfolio_circuit_breaker import (
    PortfolioCircuitAction,
    PortfolioCircuitPolicy,
    evaluate_portfolio_circuit,
)


class PortfolioCircuitBreakerTests(unittest.TestCase):
    def test_healthy_portfolio_allows_new_risk(self):
        state = evaluate_portfolio_circuit(
            equity_usd=100_000.0,
            high_watermark_equity_usd=102_000.0,
            daily_start_equity_usd=100_000.0,
            stress_loss_fraction=0.02,
        )
        self.assertEqual(state.action, PortfolioCircuitAction.ALLOW)

    def test_drawdown_halts_new_risk(self):
        state = evaluate_portfolio_circuit(
            equity_usd=91_000.0,
            high_watermark_equity_usd=100_000.0,
            daily_start_equity_usd=92_000.0,
            stress_loss_fraction=0.02,
        )
        self.assertEqual(state.action, PortfolioCircuitAction.HALT_NEW_RISK)
        self.assertIn("PORTFOLIO_DRAWDOWN_BREACH", state.reason_codes)

    def test_stress_halts_new_risk(self):
        state = evaluate_portfolio_circuit(
            equity_usd=100_000.0,
            high_watermark_equity_usd=100_000.0,
            daily_start_equity_usd=100_000.0,
            stress_loss_fraction=0.051,
        )
        self.assertEqual(state.action, PortfolioCircuitAction.HALT_NEW_RISK)
        self.assertIn("PORTFOLIO_STRESS_BREACH", state.reason_codes)

    def test_emergency_drawdown_requires_exit_but_does_not_execute(self):
        state = evaluate_portfolio_circuit(
            equity_usd=87_000.0,
            high_watermark_equity_usd=100_000.0,
            daily_start_equity_usd=90_000.0,
            stress_loss_fraction=0.04,
        )
        self.assertEqual(state.action, PortfolioCircuitAction.EMERGENCY_EXIT_REQUIRED)
        self.assertIn("EMERGENCY_DRAWDOWN_BREACH", state.reason_codes)

    def test_emergency_stress_requires_exit(self):
        state = evaluate_portfolio_circuit(
            equity_usd=100_000.0,
            high_watermark_equity_usd=100_000.0,
            daily_start_equity_usd=100_000.0,
            stress_loss_fraction=0.10,
        )
        self.assertEqual(state.action, PortfolioCircuitAction.EMERGENCY_EXIT_REQUIRED)
        self.assertIn("EMERGENCY_STRESS_BREACH", state.reason_codes)

    def test_invalid_threshold_order_is_rejected(self):
        with self.assertRaises(ValueError):
            evaluate_portfolio_circuit(
                equity_usd=100_000.0,
                high_watermark_equity_usd=100_000.0,
                daily_start_equity_usd=100_000.0,
                stress_loss_fraction=0.02,
                policy=PortfolioCircuitPolicy(
                    max_drawdown_fraction=0.08,
                    emergency_drawdown_fraction=0.07,
                ),
            )


if __name__ == "__main__":
    unittest.main()
