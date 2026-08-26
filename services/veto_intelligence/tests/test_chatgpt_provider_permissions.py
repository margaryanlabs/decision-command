import unittest

from veto_intelligence.chatgpt_provider_permissions import verify_binance_permissions, verify_bybit_permissions


class ProviderPermissionTests(unittest.TestCase):
    def test_binance_read_only_passes(self):
        result = verify_binance_permissions({
            "enableReading": True,
            "enableWithdrawals": False,
            "enableSpotAndMarginTrading": False,
            "enableFutures": False,
        })
        self.assertTrue(result.verified_read_only)

    def test_binance_trading_permission_fails(self):
        result = verify_binance_permissions({
            "enableReading": True,
            "enableWithdrawals": False,
            "enableSpotAndMarginTrading": False,
            "enableFutures": True,
        })
        self.assertFalse(result.verified_read_only)
        self.assertIn("futures trading permission is enabled", result.reasons)

    def test_binance_incomplete_payload_fails_closed(self):
        self.assertFalse(verify_binance_permissions({"enableReading": True}).verified_read_only)

    def test_bybit_read_only_passes(self):
        result = verify_bybit_permissions({"readOnly": 1, "permissions": {"ContractTrade": ["Position"]}})
        self.assertTrue(result.verified_read_only)

    def test_bybit_non_readonly_fails(self):
        result = verify_bybit_permissions({"readOnly": 0, "permissions": {}})
        self.assertFalse(result.verified_read_only)

    def test_bybit_write_permission_fails(self):
        result = verify_bybit_permissions({"readOnly": 1, "permissions": {"ContractTrade": ["Order"]}})
        self.assertFalse(result.verified_read_only)


if __name__ == "__main__":
    unittest.main()
