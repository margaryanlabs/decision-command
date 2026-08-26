import unittest

from veto_intelligence.chatgpt_provider_adapters import normalize_binance_positions, normalize_bybit_positions


class ProviderAdapterTests(unittest.TestCase):
    def test_binance_long_and_short_signed_notional(self):
        rows = [
            {"symbol": "BTCUSDT", "positionAmt": "0.5", "markPrice": "100000"},
            {"symbol": "ETHUSDT", "positionAmt": "-2", "markPrice": "4000"},
        ]
        result = normalize_binance_positions(rows)
        self.assertEqual(result[0].signed_notional_usd, 50000)
        self.assertEqual(result[1].signed_notional_usd, -8000)
        self.assertEqual(result[0].factor_exposures["crypto_beta"], 1.0)

    def test_bybit_side_controls_sign(self):
        rows = [
            {"symbol": "SOLUSDT", "side": "Sell", "size": "10", "markPrice": "200"},
        ]
        result = normalize_bybit_positions(rows)
        self.assertEqual(result[0].signed_notional_usd, -2000)
        self.assertEqual(result[0].asset, "SOL")

    def test_zero_positions_are_ignored(self):
        self.assertEqual(normalize_binance_positions([{"symbol": "BTCUSDT", "positionAmt": "0", "markPrice": "1"}]), [])

    def test_non_finite_provider_data_fails_closed(self):
        with self.assertRaises(ValueError):
            normalize_bybit_positions([{"symbol": "BTCUSDT", "side": "Buy", "size": "nan", "markPrice": "100"}])

    def test_invalid_bybit_side_fails_closed(self):
        with self.assertRaises(ValueError):
            normalize_bybit_positions([{"symbol": "BTCUSDT", "side": "", "size": "1", "markPrice": "100"}])


if __name__ == "__main__":
    unittest.main()
