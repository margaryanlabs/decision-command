import asyncio
import unittest
from datetime import datetime, timezone

from veto_intelligence.auxiliary_collector import AuxiliaryMarketCollector
from veto_intelligence.canonical import ContractType, MarketType
from veto_intelligence.market_storage import NullMarketSink
from veto_intelligence.stream_adapters import (
    DERIBIT_PERPETUAL_ASSETS,
    BinanceStreamAdapter,
    DeribitStreamAdapter,
    OkxStreamAdapter,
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


class _BlockingSnapshots(_FakeSnapshots):
    def __init__(self) -> None:
        super().__init__()
        self.started = asyncio.Event()
        self.release = asyncio.Event()

    async def fetch(self, provider: str, asset: str, *, received_at=None):
        self.assets.append(asset)
        self.started.set()
        await self.release.wait()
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


class AuxiliaryRecoveryTests(unittest.IsolatedAsyncioTestCase):
    def test_binance_uses_self_contained_top20_depth_stream(self) -> None:
        adapter = BinanceStreamAdapter()
        subscriptions = adapter.subscriptions(("BTC", "ETH"))
        params = subscriptions[0]["params"]
        self.assertIn("btcusdt@depth20@100ms", params)
        self.assertIn("ethusdt@depth20@100ms", params)
        self.assertNotIn("btcusdt@depth@100ms", params)

        now = datetime.now(timezone.utc)
        payload = {
            "stream": "btcusdt@depth20@100ms",
            "data": {
                "e": "depthUpdate",
                "E": int(now.timestamp() * 1000),
                "s": "BTCUSDT",
                "U": 10,
                "u": 20,
                "pu": 9,
                "b": [["100", "1"]],
                "a": [["101", "2"]],
            },
        }
        row = next(iter(adapter.parse(payload, now)))
        self.assertEqual(row.observation_type, "order_book_snapshot")
        self.assertEqual(row.values["snapshot_depth_levels"], 20)
        self.assertEqual(row.values["previous_sequence"], 9)

    async def test_binance_self_contained_stream_skips_rest_snapshot_recovery(self) -> None:
        collector = AuxiliaryMarketCollector(
            symbols=("BTC", "ETH"),
            providers=("binance",),
            sink=NullMarketSink(),
        )
        snapshots = _FakeSnapshots()
        collector.snapshots = snapshots
        ok = await collector._recover_snapshots(BinanceStreamAdapter())

        self.assertTrue(ok)
        self.assertEqual(snapshots.assets, [])

    def test_deribit_subscriptions_only_include_listed_perpetuals(self) -> None:
        adapter = DeribitStreamAdapter()
        subscriptions = adapter.subscriptions(("BTC", "ETH", "AAVE", "SOL"))
        channels = subscriptions[0]["params"]["channels"]
        self.assertEqual(DERIBIT_PERPETUAL_ASSETS, frozenset({"BTC", "ETH"}))
        self.assertTrue(channels)
        self.assertTrue(all(".BTC-PERPETUAL." in row or ".ETH-PERPETUAL." in row for row in channels))
        self.assertFalse(any("AAVE" in row or "SOL" in row for row in channels))

    def test_okx_stream_snapshot_resets_incremental_sequence_baseline(self) -> None:
        adapter = OkxStreamAdapter()
        collector = AuxiliaryMarketCollector(
            symbols=("BTC",),
            providers=("okx",),
            sink=NullMarketSink(),
        )
        now = datetime.now(timezone.utc)
        snapshot_payload = {
            "arg": {"channel": "books", "instId": "BTC-USDT-SWAP"},
            "action": "snapshot",
            "data": [{
                "ts": str(int(now.timestamp() * 1000)),
                "seqId": 101,
                "prevSeqId": -1,
                "bids": [["100", "1"]],
                "asks": [["101", "1"]],
            }],
        }
        snapshot = next(iter(adapter.parse(snapshot_payload, now)))
        self.assertEqual(snapshot.observation_type, "order_book_snapshot")
        collector._normalize_live_event(snapshot, now)

        update_payload = {
            "arg": {"channel": "books", "instId": "BTC-USDT-SWAP"},
            "action": "update",
            "data": [{
                "ts": str(int(now.timestamp() * 1000)),
                "seqId": 102,
                "prevSeqId": 101,
                "bids": [["100.5", "1"]],
                "asks": [["101", "1"]],
            }],
        }
        update = next(iter(adapter.parse(update_payload, now)))
        normalized = collector._normalize_live_event(update, now)
        self.assertEqual(update.observation_type, "order_book_update")
        self.assertNotIn("SEQUENCE_GAP", normalized.quality_flags)

    def test_deribit_stream_snapshot_resets_incremental_sequence_baseline(self) -> None:
        adapter = DeribitStreamAdapter()
        collector = AuxiliaryMarketCollector(
            symbols=("BTC",),
            providers=("deribit",),
            sink=NullMarketSink(),
        )
        now = datetime.now(timezone.utc)
        snapshot_payload = {
            "params": {
                "channel": "book.BTC-PERPETUAL.100ms",
                "data": {
                    "instrument_name": "BTC-PERPETUAL",
                    "timestamp": int(now.timestamp() * 1000),
                    "type": "snapshot",
                    "change_id": 501,
                    "bids": [["new", 100, 1]],
                    "asks": [["new", 101, 1]],
                },
            },
        }
        snapshot = next(iter(adapter.parse(snapshot_payload, now)))
        self.assertEqual(snapshot.observation_type, "order_book_snapshot")
        collector._normalize_live_event(snapshot, now)

        update_payload = {
            "params": {
                "channel": "book.BTC-PERPETUAL.100ms",
                "data": {
                    "instrument_name": "BTC-PERPETUAL",
                    "timestamp": int(now.timestamp() * 1000),
                    "type": "change",
                    "change_id": 502,
                    "prev_change_id": 501,
                    "bids": [["change", 100, 2]],
                    "asks": [],
                },
            },
        }
        update = next(iter(adapter.parse(update_payload, now)))
        normalized = collector._normalize_live_event(update, now)
        self.assertEqual(update.observation_type, "order_book_update")
        self.assertNotIn("SEQUENCE_GAP", normalized.quality_flags)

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

    async def test_gap_recovery_is_scheduled_without_blocking_receive_path(self) -> None:
        collector = AuxiliaryMarketCollector(
            symbols=("BTC",),
            providers=("deribit",),
            sink=NullMarketSink(),
        )
        snapshots = _BlockingSnapshots()
        collector.snapshots = snapshots
        adapter = DeribitStreamAdapter()

        collector._schedule_snapshot_recovery(adapter, ("BTC",))
        task = collector._recovery_tasks["deribit"]
        self.assertFalse(task.done())
        await asyncio.wait_for(snapshots.started.wait(), timeout=1.0)
        self.assertFalse(task.done())
        self.assertIn("BTC", collector._recovering_assets["deribit"])

        snapshots.release.set()
        await asyncio.wait_for(task, timeout=1.0)
        self.assertEqual(snapshots.assets, ["BTC"])
        self.assertNotIn("deribit", collector._recovery_tasks)
        self.assertNotIn("deribit", collector._recovering_assets)


if __name__ == "__main__":
    unittest.main()
