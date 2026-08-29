import unittest

from veto_intelligence.private_portfolio_ingest import normalize_provider_position


class PrivatePortfolioIngestTests(unittest.TestCase):
    def test_normalizes_position(self):
        row = normalize_provider_position({
            "instrument_id": " btc-usdt ",
            "asset": "btc",
            "signed_notional_usd": "12500.5",
            "factor_exposures": {"crypto_beta": 1.0},
        })
        self.assertEqual(row.instrument_id, "BTC-USDT")
        self.assertEqual(row.asset, "BTC")
        self.assertEqual(row.signed_notional_usd, 12500.5)

    def test_rejects_nonfinite_notional(self):
        with self.assertRaises(ValueError):
            normalize_provider_position({"instrument_id": "BTC", "signed_notional_usd": float("inf")})

    def test_rejects_extreme_factor_loading(self):
        with self.assertRaises(ValueError):
            normalize_provider_position({
                "instrument_id": "BTC",
                "signed_notional_usd": 1000,
                "factor_exposures": {"crypto_beta": 99},
            })


if __name__ == "__main__":
    unittest.main()
