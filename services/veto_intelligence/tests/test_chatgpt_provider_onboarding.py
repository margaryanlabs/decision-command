import unittest

from veto_intelligence.chatgpt_provider_onboarding import fetch_and_verify_permissions


class FakeResponse:
    def __init__(self, payload):
        self._payload = payload
    def raise_for_status(self):
        return None
    def json(self):
        return self._payload


class FakeClient:
    def __init__(self, payload):
        self.payload = payload
        self.calls = []
    async def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return FakeResponse(self.payload)


class ProviderOnboardingPermissionTests(unittest.IsolatedAsyncioTestCase):
    async def test_binance_read_only_key_is_accepted(self):
        client = FakeClient({
            "enableReading": True,
            "enableWithdrawals": False,
            "enableSpotAndMarginTrading": False,
            "enableFutures": False,
        })
        result = await fetch_and_verify_permissions(
            "BINANCE",
            credentials={"api_key": "k", "api_secret": "s"},
            client=client,
        )
        self.assertTrue(result.verified_read_only)
        self.assertIn("apiRestrictions", client.calls[0][0])

    async def test_binance_trading_key_is_rejected(self):
        client = FakeClient({
            "enableReading": True,
            "enableWithdrawals": False,
            "enableSpotAndMarginTrading": False,
            "enableFutures": True,
        })
        result = await fetch_and_verify_permissions(
            "BINANCE",
            credentials={"api_key": "k", "api_secret": "s"},
            client=client,
        )
        self.assertFalse(result.verified_read_only)

    async def test_bybit_read_only_key_is_accepted(self):
        client = FakeClient({
            "retCode": 0,
            "retMsg": "OK",
            "result": {"readOnly": 1, "permissions": {"ContractTrade": ["Position"]}},
        })
        result = await fetch_and_verify_permissions(
            "BYBIT",
            credentials={"api_key": "k", "api_secret": "s"},
            client=client,
        )
        self.assertTrue(result.verified_read_only)
        self.assertIn("query-api", client.calls[0][0])

    async def test_bybit_write_capability_is_rejected(self):
        client = FakeClient({
            "retCode": 0,
            "result": {"readOnly": 1, "permissions": {"ContractTrade": ["Order"]}},
        })
        result = await fetch_and_verify_permissions(
            "BYBIT",
            credentials={"api_key": "k", "api_secret": "s"},
            client=client,
        )
        self.assertFalse(result.verified_read_only)

    async def test_unsupported_provider_fails_closed(self):
        with self.assertRaises(ValueError):
            await fetch_and_verify_permissions(
                "OKX",
                credentials={"api_key": "k", "api_secret": "s"},
                client=FakeClient({}),
            )


if __name__ == "__main__":
    unittest.main()
