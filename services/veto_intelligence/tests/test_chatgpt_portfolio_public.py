import unittest

from veto_intelligence.chatgpt_portfolio_public import analyze_explicit_portfolio_impact


class ExplicitPortfolioImpactTests(unittest.TestCase):
    def test_breach_returns_portfolio_veto(self):
        result = analyze_explicit_portfolio_impact(
            account_equity_usd=100_000,
            positions=[
                {
                    "instrument_id": "BTC-USD",
                    "asset": "BTC",
                    "signed_notional_usd": 60_000,
                    "factor_exposures": {"crypto_beta": 1.0},
                }
            ],
            proposed_asset="BTC",
            proposed_signed_notional_usd=40_000,
            proposed_factor_exposures={"crypto_beta": 1.0},
            maximum_gross_leverage=0.8,
            maximum_asset_concentration=0.75,
        )
        self.assertEqual(result["posture"], "PORTFOLIO_VETO")
        self.assertTrue(result["impact"]["limit_breached"])
        self.assertEqual(result["portfolio_scope"], "EXPLICIT_EPHEMERAL_INPUT_ONLY")

    def test_clean_portfolio_stays_within_limits(self):
        result = analyze_explicit_portfolio_impact(
            account_equity_usd=100_000,
            positions=[],
            proposed_asset="ETH",
            proposed_signed_notional_usd=10_000,
            proposed_factor_exposures={"crypto_beta": 0.8},
            maximum_gross_leverage=1.5,
            maximum_asset_concentration=0.35,
        )
        self.assertEqual(result["posture"], "PORTFOLIO_WITHIN_LIMITS")
        self.assertFalse(result["impact"]["limit_breached"])
        self.assertEqual(result["impact"]["warnings"], [])

    def test_worsening_factor_exposure_returns_caution(self):
        result = analyze_explicit_portfolio_impact(
            account_equity_usd=100_000,
            positions=[
                {
                    "instrument_id": "BTC-USD",
                    "asset": "BTC",
                    "signed_notional_usd": 60_000,
                    "factor_exposures": {"crypto_beta": 1.0},
                }
            ],
            proposed_asset="ETH",
            proposed_signed_notional_usd=10_000,
            proposed_factor_exposures={"crypto_beta": 1.0},
            maximum_gross_leverage=2.0,
            maximum_asset_concentration=0.8,
        )
        self.assertEqual(result["posture"], "PORTFOLIO_CAUTION")
        self.assertFalse(result["impact"]["limit_breached"])
        self.assertTrue(any("crypto_beta" in warning for warning in result["impact"]["warnings"]))

    def test_invalid_equity_fails(self):
        with self.assertRaises(ValueError):
            analyze_explicit_portfolio_impact(
                account_equity_usd=0,
                positions=[],
                proposed_asset="BTC",
                proposed_signed_notional_usd=1_000,
            )

    def test_invalid_position_row_fails(self):
        with self.assertRaises(ValueError):
            analyze_explicit_portfolio_impact(
                account_equity_usd=100_000,
                positions=[{"asset": "BTC", "signed_notional_usd": 10_000}],
                proposed_asset="ETH",
                proposed_signed_notional_usd=1_000,
            )

    def test_boundary_explicitly_denies_connected_private_state(self):
        result = analyze_explicit_portfolio_impact(
            account_equity_usd=50_000,
            positions=[],
            proposed_asset="XAU",
            proposed_signed_notional_usd=5_000,
        )
        boundary = result["boundary"].lower()
        self.assertIn("explicitly supplied", boundary)
        self.assertIn("did not connect", boundary)
        self.assertIn("persist", boundary)


if __name__ == "__main__":
    unittest.main()
