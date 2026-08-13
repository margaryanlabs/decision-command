from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

import httpx

from veto_intelligence.canonical import InstrumentRegistry, MarketType, NormalizationState
from veto_intelligence.historical_adapters import BinanceHistoricalProvider
from veto_intelligence.options_engine import (
    OptionObservation,
    build_options_surface,
    parse_deribit_name,
    parse_deribit_summary,
)
from veto_intelligence.quality_monitor import DataQualityMonitor
from veto_intelligence.snapshot_recovery import PublicSnapshotRecovery
from veto_intelligence.stream_adapters import (
    BinanceStreamAdapter,
    CoinbaseStreamAdapter,
    DeribitStreamAdapter,
    HyperliquidStreamAdapter,
    OkxStreamAdapter,
)


class ProviderDataCoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)

    def test_binance_adapter_preserves_provider_payload_and_sequence(self) -> None:
        payload = {
            "stream": "btcusdt@aggTrade",
            "data": {
                "e": "aggTrade",
                "E": 1_786_708_800_000,
                "s": "BTCUSDT",
                "a": 42,
                "p": "100000.0",
                "q": "0.1",
                "m": True,
            },
        }
        rows = list(BinanceStreamAdapter().parse(payload, self.now))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].observation_type, "trade")
        self.assertEqual(rows[0].values["side"], "sell")
        self.assertEqual(rows[0].sequence_id, 42)
        self.assertEqual(rows[0].raw_payload, payload)

    def test_okx_adapter_exposes_provider_previous_sequence(self) -> None:
        payload = {
            "arg": {"channel": "books", "instId": "ETH-USDT-SWAP"},
            "data": [
                {
                    "ts": "1786708800000",
                    "seqId": 12,
                    "prevSeqId": 10,
                    "bids": [["3000", "1", "0", "1"]],
                    "asks": [["3001", "1", "0", "1"]],
                }
            ],
        }
        row = list(OkxStreamAdapter().parse(payload, self.now))[0]
        self.assertEqual(row.values["previous_sequence"], 10)
        self.assertEqual(row.sequence_id, 12)

    def test_coinbase_adapter_keeps_spot_separate_from_perpetual(self) -> None:
        payload = {
            "channel": "market_trades",
            "sequence_num": 9,
            "timestamp": "2026-08-14T12:00:00Z",
            "events": [
                {
                    "trades": [
                        {
                            "product_id": "BTC-USD",
                            "trade_id": "t1",
                            "price": "100000",
                            "size": "0.01",
                            "side": "BUY",
                        }
                    ]
                }
            ],
        }
        row = list(CoinbaseStreamAdapter().parse(payload, self.now))[0]
        self.assertEqual(row.market_type, MarketType.SPOT)
        self.assertEqual(row.provider_symbol, "BTC-USD")

    def test_coinbase_heartbeat_does_not_create_a_fake_instrument(self) -> None:
        payload = {
            "channel": "heartbeats",
            "sequence_num": 10,
            "timestamp": "2026-08-14T12:00:00Z",
            "events": [{"heartbeat_counter": "20", "current_time": "2026-08-14T12:00:00Z"}],
        }
        self.assertEqual(list(CoinbaseStreamAdapter().parse(payload, self.now)), [])

    def test_hyperliquid_base_symbol_has_explicit_usd_quote(self) -> None:
        payload = {
            "channel": "l2Book",
            "data": {
                "coin": "BTC",
                "time": 1_786_708_800_000,
                "levels": [[{"px": "100000", "sz": "1"}], [{"px": "100001", "sz": "1"}]],
            },
        }
        row = list(HyperliquidStreamAdapter().parse(payload, self.now))[0]
        instrument = InstrumentRegistry().resolve(
            venue=row.venue,
            provider_symbol=row.provider_symbol,
            market_type=row.market_type,
            contract_type=row.contract_type,
            quote_currency=row.quote_currency,
        )
        self.assertEqual(instrument.canonical_id, "BTC-USD:perpetual")

    def test_non_contiguous_provider_ids_do_not_emit_false_sequence_gaps(self) -> None:
        instrument = InstrumentRegistry().resolve(
            venue="coinbase",
            provider_symbol="BTC-USD",
            market_type=MarketType.SPOT,
        )
        normalizer = NormalizationState()
        first = normalizer.normalize(
            provider="coinbase",
            venue="coinbase",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now,
            ingestion_timestamp=self.now,
            sequence_id=100,
            values={"price": 100.0, "sequence_contiguous": False},
        )
        second = normalizer.normalize(
            provider="coinbase",
            venue="coinbase",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now + timedelta(seconds=1),
            ingestion_timestamp=self.now + timedelta(seconds=1),
            sequence_id=500,
            values={"price": 101.0, "sequence_contiguous": False},
        )
        self.assertNotIn("SEQUENCE_GAP", first.quality_flags)
        self.assertNotIn("SEQUENCE_GAP", second.quality_flags)

    def test_deribit_uses_100ms_public_channel_not_privileged_raw(self) -> None:
        messages = DeribitStreamAdapter().subscriptions(("BTC",))
        channels = messages[0]["params"]["channels"]
        self.assertTrue(all(channel.endswith(".100ms") for channel in channels))
        self.assertFalse(any(channel.endswith(".raw") for channel in channels))

    def test_quality_monitor_downgrades_on_gap_and_disconnect(self) -> None:
        registry = InstrumentRegistry()
        instrument = registry.resolve(
            venue="binance",
            provider_symbol="BTCUSDT",
            market_type=MarketType.PERPETUAL,
        )
        normalizer = NormalizationState()
        monitor = DataQualityMonitor(stale_after_seconds=10, invalid_after_seconds=60)
        first = normalizer.normalize(
            provider="binance",
            venue="binance",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now,
            ingestion_timestamp=self.now,
            sequence_id=1,
            values={"price": 100.0},
        )
        gap = normalizer.normalize(
            provider="binance",
            venue="binance",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now + timedelta(seconds=1),
            ingestion_timestamp=self.now + timedelta(seconds=1),
            sequence_id=3,
            values={"price": 101.0},
        )
        monitor.observe(first)
        monitor.observe(gap)
        degraded = monitor.snapshot(
            instrument_id=instrument.canonical_id,
            observation_type="trade",
            now=self.now + timedelta(seconds=2),
        )
        self.assertEqual(degraded.status, "DEGRADED")
        self.assertTrue(any(row.incident_type == "SEQUENCE_GAP" for row in degraded.incidents))
        monitor.disconnected("binance", detected_at=self.now + timedelta(seconds=3))
        invalid = monitor.snapshot(
            instrument_id=instrument.canonical_id,
            observation_type="trade",
            now=self.now + timedelta(seconds=3),
        )
        self.assertEqual(invalid.status, "INVALID")
        self.assertEqual(invalid.confidence_multiplier, 0)

    def test_options_surface_never_invents_25_delta_without_greeks(self) -> None:
        parsed = parse_deribit_summary(
            {
                "instrument_name": "BTC-28AUG26-100000-C",
                "underlying_price": 100_000,
                "mark_iv": 55,
                "open_interest": 10,
                "volume": 5,
            },
            observed_at=self.now,
        )
        assert parsed is not None
        put = OptionObservation(
            **{
                **{field: getattr(parsed, field) for field in parsed.__dataclass_fields__},
                "instrument_name": "BTC-28AUG26-100000-P",
                "option_type": "put",
                "mark_iv": 58,
            }
        )
        surface = build_options_surface([parsed, put], minimum_contracts=8)
        self.assertEqual(surface.atm_iv, 56.5)
        self.assertEqual(surface.put_call_skew, 3)
        self.assertIsNone(surface.risk_reversal_25d)
        self.assertLess(surface.quality, 50)

    def test_deribit_name_parser_is_strict(self) -> None:
        underlying, expiry, strike, kind = parse_deribit_name("ETH-28AUG26-3000-P")
        self.assertEqual((underlying, strike, kind), ("ETH", 3000.0, "put"))
        self.assertEqual(expiry.tzinfo, timezone.utc)
        with self.assertRaises(ValueError):
            parse_deribit_name("BTC-PERPETUAL")


class HistoricalAdapterTests(unittest.IsolatedAsyncioTestCase):
    async def test_binance_snapshot_recovery_establishes_a_sequence_checkpoint(self) -> None:
        now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        def handler(request: httpx.Request) -> httpx.Response:
            self.assertEqual(request.url.path, "/fapi/v1/depth")
            self.assertEqual(request.url.params["symbol"], "BTCUSDT")
            return httpx.Response(
                200,
                json={
                    "lastUpdateId": 100,
                    "bids": [["100", "2"]],
                    "asks": [["101", "3"]],
                },
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            recovery = PublicSnapshotRecovery(client)
            snapshot = await recovery.fetch("binance", "BTC", received_at=now)
        self.assertEqual(snapshot.observation_type, "order_book_snapshot")
        self.assertEqual(snapshot.sequence_id, 100)
        self.assertEqual(snapshot.values["last_update_id"], 100)
        instrument = InstrumentRegistry().resolve(
            venue=snapshot.venue,
            provider_symbol=snapshot.provider_symbol,
            market_type=snapshot.market_type,
            contract_type=snapshot.contract_type,
        )
        normalizer = NormalizationState()
        normalizer.set_sequence_checkpoint(
            provider=snapshot.provider,
            instrument_id=instrument.canonical_id,
            observation_type="order_book_update",
            sequence_id=snapshot.sequence_id,
        )
        update = normalizer.normalize(
            provider=snapshot.provider,
            venue=snapshot.venue,
            instrument=instrument,
            observation_type="order_book_update",
            provider_timestamp=now,
            ingestion_timestamp=now,
            sequence_id=102,
            values={"first_update_id": 101, "bids": [], "asks": []},
        )
        self.assertNotIn("SEQUENCE_GAP", update.quality_flags)

    async def test_binance_history_uses_canonical_normalizer(self) -> None:
        start = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)
        end = start + timedelta(minutes=1)
        start_ms = int(start.timestamp() * 1_000)
        end_ms = int(end.timestamp() * 1_000)

        def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json=[
                    [
                        start_ms,
                        "100",
                        "105",
                        "99",
                        "103",
                        "10",
                        end_ms,
                        "1020",
                        50,
                        "6",
                        "612",
                        "0",
                    ]
                ],
            )

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            provider = BinanceHistoricalProvider(client=client)
            rows = [row async for row in provider.observations("BTC-USDT:perpetual", start, end)]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0].instrument.canonical_id, "BTC-USDT:perpetual")
        self.assertEqual(rows[0].values["close"], 103)
        self.assertEqual(rows[0].raw_reference, f"binance:kline:BTCUSDT:{start_ms}")


if __name__ == "__main__":
    unittest.main()
