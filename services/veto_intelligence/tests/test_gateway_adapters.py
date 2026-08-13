from __future__ import annotations

import unittest

import httpx

from veto_intelligence.gateway_adapters import (
    DEFI_GATEWAY_SCHEMA,
    DexGatewayAdapter,
    GatewayClient,
)


class GatewayAdapterTests(unittest.IsolatedAsyncioTestCase):
    async def test_defi_gateway_requires_rights_and_parses_typed_rows(self) -> None:
        payload = {
            "schema_version": DEFI_GATEWAY_SCHEMA,
            "source": "licensed-defi",
            "observed_at": "2026-08-14T12:00:00Z",
            "license": {
                "license_id": "contract-1",
                "commercial_use": "allowed",
                "storage_rights": "derived_only",
                "redistribution_rights": "restricted",
                "attribution": "required",
                "verified_at": "2026-08-01T00:00:00Z",
            },
            "data": {
                "pools": [
                    {
                        "protocol": "uniswap-v3",
                        "chain": "ethereum",
                        "pool_id": "pool-1",
                        "base_asset": "ETH",
                        "quote_asset": "USDC",
                        "price": 3000,
                        "total_value_locked_usd": 10000000,
                        "active_liquidity_usd": 4000000,
                        "volume_24h_usd": 5000000,
                        "buy_volume_window_usd": 100000,
                        "sell_volume_window_usd": 90000,
                        "quality": 90,
                        "source_reference": "block:1",
                    }
                ],
                "swaps": [],
                "lending_markets": [],
                "stablecoins": [],
            },
        }

        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, json=payload)

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            adapter = DexGatewayAdapter(
                GatewayClient("https://gateway.example", client=client)
            )
            pools, swaps, lending, stablecoins, rights = await adapter.snapshot()
        self.assertEqual(pools[0].protocol, "uniswap-v3")
        self.assertEqual((swaps, lending, stablecoins), ([], [], []))
        self.assertFalse(rights.raw_storage_allowed)
        self.assertFalse(rights.redistribution_allowed)

    async def test_missing_license_envelope_is_rejected(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "schema_version": DEFI_GATEWAY_SCHEMA,
                    "source": "bad",
                    "observed_at": "2026-08-14T12:00:00Z",
                    "data": {},
                },
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            gateway = GatewayClient("https://gateway.example", client=client)
            with self.assertRaises(ValueError):
                await gateway.fetch("snapshot", expected_schema=DEFI_GATEWAY_SCHEMA)

    def test_plain_http_gateway_is_rejected_outside_localhost(self) -> None:
        with self.assertRaises(ValueError):
            GatewayClient("http://gateway.example")


if __name__ == "__main__":
    unittest.main()
