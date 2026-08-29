import unittest

from veto_intelligence.chatgpt_provider_sync import _binance_signature, _bybit_signature, _require_credential


class ProviderSyncBoundaryTests(unittest.TestCase):
    def test_binance_signature_is_deterministic(self):
        value = _binance_signature("secret", {"timestamp": 123, "recvWindow": 5000})
        self.assertEqual(len(value), 64)
        self.assertEqual(value, _binance_signature("secret", {"timestamp": 123, "recvWindow": 5000}))

    def test_bybit_signature_is_deterministic(self):
        value = _bybit_signature("secret", timestamp="123", api_key="key", recv_window="5000", query="category=linear")
        self.assertEqual(len(value), 64)
        self.assertEqual(value, _bybit_signature("secret", timestamp="123", api_key="key", recv_window="5000", query="category=linear"))

    def test_missing_credentials_fail_closed(self):
        with self.assertRaises(ValueError):
            _require_credential({}, "api_secret")


if __name__ == "__main__":
    unittest.main()
