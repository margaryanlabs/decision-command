import unittest
from datetime import datetime, timezone

from veto_intelligence.auxiliary_collector import AuxiliaryMarketCollector
from veto_intelligence.canonical import ContractType, MarketType
from veto_intelligence.market_storage import NullMarketSink
from veto_intelligence.stream_adapters import (
    DERIBIT_PERPETUAL_ASSETS,
    DeribitStreamAdapter,
    RawProviderEvent,
)


class _FakeSnapshots:
    def __init__(self) -> None:
        self.assets: list[str] = []

    async def fetch(self, provider: str, asset: str, *, received_at=None):
        self.assets.append(asset)
        now = received_at or datetime.now(timezone.utc)
        return RawProviderEvent(
            provider=provider,
            venue=provider,
            provider_symbol=f"{asset}-PERPETUAL",
            market_type=MarketType.PERPETUAL,
            contract_type=ContractType.INVERSE,
            observation_type="order_book_snapshot",
            provider_timestamp=now,
            values={"bids": [[100.0, 1.0]], "asks": [[101.0, 1.0]]},
            sequence_id=100,
            raw_payload={"asset": asset},
            quote_currency="USD",
        )

    async def close(self) -> None:
        return None


class AuxiliaryRecoveryTests(unittest.IsolatedAsyncioTestCase):
    def test_deribit_subscriptions_only_include_listed_perpetuals(self) -> None:
        adapter = DeribitStreamAdapter()
        subscriptions = adapter.subscriptions(("BTC", "ETH", "AAVE", "SOL"))
        channels = subscriptions[0]["params"]["channels"]
        self.assertEqual(DERIBIT_PERPETUAL_ASSETS, frozenset({"BTC", "ETH"}))
        self.assertTrue(channels)
        self.assertTrue(all(".BTC-PERPETUAL." in row or ".ETH-PERPETUAL." in row for row in channels))
        self.assertFalse(any("AAVE" in row or "SOL" in row for row in channels))

    async def test_deribit_snapshot_recovery_skips_unlisted_assets(self) -> None:
        incidents: list[tuple[str, str, str]] = []

        async def incident(provider: str, severity: str, detail: str) -> None:
            incidents.append((provider, severity, detail))

        collector = AuxiliaryMarketCollector(
            symbols=("BTC", "ETH", "AAVE", "SOL"),
            providers=("deribit",),
            sink=NullMarketSink(),
            incident_handler=incident,
        )
        snapshots = _FakeSnapshots()
        collector.snapshots = snapshots
        ok = await collector._recover_snapshots(DeribitStreamAdapter())

        self.assertTrue(ok)
        self.assertEqual(set(snapshots.assets), {"BTC", "ETH"})
        self.assertEqual(len(collector.pending), 2)
        self.assertFalse(incidents)


if __name__ == "__main__":
    unittest.main()
