import unittest

from veto_intelligence.canary_gate import (
    CanaryEvidence,
    CanaryState,
    evaluate_canary_eligibility,
)
from veto_intelligence.credential_vault import validate_scopes
from veto_intelligence.paper_performance import (
    PaperTradeResult,
    summarize_paper_performance,
)


class CanaryAndPerformanceTests(unittest.TestCase):
    def profitable_sample(self, n=220):
        rows = []
        for i in range(n):
            win = i % 2 == 0
            rows.append(
                PaperTradeResult(
                    decision_id=f"d{i}",
                    asset="BTC",
                    regime="TREND" if i % 3 else "RANGE",
                    gross_pnl_usd=180.0 if win else -90.0,
                    fees_usd=8.0,
                    slippage_usd=5.0,
                    funding_usd=2.0,
                    risk_usd=100.0,
                    holding_minutes=45.0,
                )
            )
        return rows

    def test_performance_includes_execution_costs(self):
        summary = summarize_paper_performance(
            self.profitable_sample(20), starting_equity_usd=100_000.0
        )
        self.assertGreater(summary.net_pnl_usd, 0)
        self.assertGreater(summary.fees_slippage_funding_usd, 0)
        self.assertIsNotNone(summary.profit_factor)
        self.assertGreater(summary.profit_factor or 0.0, 1.0)

    def test_canary_is_blocked_without_operational_proof(self):
        summary = summarize_paper_performance(
            self.profitable_sample(), starting_equity_usd=100_000.0
        )
        directive = evaluate_canary_eligibility(
            CanaryEvidence(
                performance=summary,
                gross_profit_usd=20_000.0,
                recovery_drills_passed=0,
                unresolved_execution_incidents=0,
                private_adapter_verified=False,
                secret_vault_verified=False,
                protective_order_verified=True,
                reconciliation_verified=True,
            )
        )
        self.assertEqual(directive.state, CanaryState.BLOCKED)
        self.assertIn("RECOVERY_DRILLS_INCOMPLETE", directive.reasons)
        self.assertIn("PRIVATE_ADAPTER_NOT_VERIFIED", directive.reasons)

    def test_canary_caps_initial_live_equity(self):
        summary = summarize_paper_performance(
            self.profitable_sample(), starting_equity_usd=100_000.0
        )
        directive = evaluate_canary_eligibility(
            CanaryEvidence(
                performance=summary,
                gross_profit_usd=20_000.0,
                recovery_drills_passed=3,
                unresolved_execution_incidents=0,
                private_adapter_verified=True,
                secret_vault_verified=True,
                protective_order_verified=True,
                reconciliation_verified=True,
            )
        )
        self.assertEqual(directive.state, CanaryState.ELIGIBLE)
        self.assertEqual(directive.maximum_equity_fraction, 0.01)

    def test_vault_rejects_withdrawal_scope(self):
        with self.assertRaises(ValueError):
            validate_scopes(("ACCOUNT_READ", "TRADE", "WITHDRAW"))


if __name__ == "__main__":
    unittest.main()
