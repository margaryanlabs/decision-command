import unittest
from unittest.mock import patch

import httpx

from veto_intelligence import venue_context
from veto_intelligence.venue_context import (
    UnsupportedVenueSymbol,
    VenueContext,
    VenueHealthRegistry,
    fetch_deribit,
    fetch_hyperliquid,
    integrity_filter,
)


class VenueHealthTests(unittest.TestCase):
    def test_quarantine_requires_repeated_bad_observations(self):
        registry = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        one = registry.observe("okx", "BTC", healthy=False, reason="outlier")
        self.assertEqual(one.status, "HEALTHY")
        two = registry.observe("okx", "BTC", healthy=False, reason="outlier")
        self.assertEqual(two.status, "QUARANTINED")
        self.assertEqual(two.quarantines, 1)

    def test_recovery_requires_repeated_good_observations(self):
        registry = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        registry.observe("okx", "BTC", healthy=False, reason="outlier")
        registry.observe("okx", "BTC", healthy=False, reason="outlier")
        self.assertEqual(registry.observe("okx", "BTC", healthy=True).status, "QUARANTINED")
        self.assertEqual(registry.observe("okx", "BTC", healthy=True).status, "QUARANTINED")
        recovered = registry.observe("okx", "BTC", healthy=True)
        self.assertEqual(recovered.status, "HEALTHY")
        self.assertEqual(recovered.good_streak, 3)

    def test_access_denial_is_not_a_price_integrity_failure(self):
        registry = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        state = registry.mark_access_restricted("bybit", "BTC", http_status=403)
        self.assertEqual(state.status, "ACCESS_RESTRICTED")
        self.assertEqual(state.bad_streak, 0)
        self.assertEqual(state.quarantines, 0)
        self.assertEqual(state.score, 0)
        self.assertIn("HTTP 403", state.reason)
        # Three real successful observations are necessary for recovery.
        self.assertEqual(registry.observe("bybit", "BTC", healthy=True).status, "ACCESS_RESTRICTED")
        self.assertEqual(registry.observe("bybit", "BTC", healthy=True).status, "ACCESS_RESTRICTED")
        self.assertEqual(registry.observe("bybit", "BTC", healthy=True).status, "HEALTHY")

    def test_market_integrity_rejects_access_restricted_quote_if_accidentally_passed(self):
        good = VenueContext("okx", "BTC", 99.9, 100.1, 100.0, 0.0, 1_000.0)
        forbidden = VenueContext(
            "bybit", "BTC", 99.9, 100.1, 100.0, 0.0, 1_000.0,
            health_status="ACCESS_RESTRICTED", health_score=0,
        )
        accepted, rejected = integrity_filter([good, forbidden])
        self.assertEqual([row.venue for row in accepted], ["okx"])
        self.assertEqual([row.venue for row in rejected], ["bybit"])

    def test_quarantined_quote_is_excluded_even_when_current_tick_is_sane(self):
        healthy = VenueContext("bybit", "BTC", 9999, 10001, 10000, 0, 1_000_000)
        quarantined = VenueContext(
            "okx",
            "BTC",
            9999,
            10001,
            10000,
            0,
            1_000_000,
            health_status="QUARANTINED",
            health_score=30,
            health_reason="recovery pending",
        )
        accepted, rejected = integrity_filter([healthy, quarantined])
        self.assertEqual([row.venue for row in accepted], ["bybit"])
        self.assertEqual([row.venue for row in rejected], ["okx"])

    def test_forget_removes_unsupported_pair_from_registry(self):
        registry = VenueHealthRegistry(quarantine_after=2, recover_after=3)
        registry.observe("deribit", "AAVE", healthy=False, reason="not listed")
        registry.observe("deribit", "AAVE", healthy=False, reason="not listed")
        self.assertIn(("deribit", "AAVE"), registry._rows)
        registry.forget("deribit", "AAVE")
        self.assertNotIn(("deribit", "AAVE"), registry._rows)


class VenueProviderTests(unittest.IsolatedAsyncioTestCase):
    async def test_hyperliquid_uses_real_l2_top_of_book(self):
        async def fake_json(_client, _method, _url, **kwargs):
            request_type = kwargs["json"]["type"]
            if request_type == "metaAndAssetCtxs":
                return (
                    {"universe": [{"name": "BTC"}]},
                    [{"markPx": "100.05", "funding": "0.0001", "openInterest": "10"}],
                )
            if request_type == "l2Book":
                return {
                    "coin": "BTC",
                    "levels": [
                        [{"px": "100.0", "sz": "2", "n": 1}],
                        [{"px": "100.1", "sz": "3", "n": 1}],
                    ],
                }
            raise AssertionError(f"unexpected request type: {request_type}")

        with patch.object(venue_context, "_json", side_effect=fake_json):
            row = await fetch_hyperliquid(object(), "BTC")

        self.assertEqual(row.bid, 100.0)
        self.assertEqual(row.ask, 100.1)
        self.assertTrue(row.sane)

    async def test_deribit_capability_absence_is_not_a_health_failure(self):
        async def listed(_client):
            return frozenset({"BTC-PERPETUAL"})

        with patch.object(
            venue_context,
            "_deribit_perpetual_instruments",
            side_effect=listed,
        ):
            with self.assertRaises(UnsupportedVenueSymbol):
                await fetch_deribit(object(), "AAVE")

    async def test_http_451_is_access_unavailability_not_outlier(self):
        async def failed_provider(_client, symbol):
            request = httpx.Request("GET", "https://provider.example.invalid/market")
            response = httpx.Response(451, request=request)
            raise httpx.HTTPStatusError(
                "Not available to this endpoint", request=request, response=response,
            )

        async def healthy_provider(_client, symbol):
            return VenueContext("healthy_provider", symbol, 99.9, 100.1, 100.0, 0.0, 1_000.0)

        failed_provider.__name__ = "fetch_restricted_provider"
        healthy_provider.__name__ = "fetch_healthy_provider"
        registry = venue_context.VENUE_HEALTH
        registry._rows.clear()
        with patch.object(venue_context, "FETCHERS", (failed_provider, healthy_provider)):
            rows = await venue_context.fetch_all("BTC")
        self.assertEqual([row.venue for row in rows], ["healthy_provider"])
        state = registry.state("restricted_provider", "BTC")
        self.assertEqual(state.status, "ACCESS_RESTRICTED")
        self.assertEqual(state.bad_streak, 0)
        self.assertIn("HTTP 451", state.reason)

    async def test_fetch_all_forgets_unsupported_provider_instead_of_quarantining(self):
        async def fetch_supported(_client, symbol):
            return VenueContext("supported", symbol, 99.9, 100.1, 100.0, 0.0, 1_000.0)

        async def fetch_unsupported(_client, symbol):
            raise UnsupportedVenueSymbol(f"unsupported {symbol}")

        registry = venue_context.VENUE_HEALTH
        registry._rows.clear()
        registry.observe("unsupported", "BTC", healthy=False, reason="old false failure")
        registry.observe("unsupported", "BTC", healthy=False, reason="old false failure")
        self.assertEqual(registry.state("unsupported", "BTC").status, "QUARANTINED")

        with patch.object(
            venue_context,
            "FETCHERS",
            (fetch_supported, fetch_unsupported),
        ):
            rows = await venue_context.fetch_all("BTC")

        self.assertEqual([row.venue for row in rows], ["supported"])
        self.assertNotIn(("unsupported", "BTC"), registry._rows)


if __name__ == "__main__":
    unittest.main()
