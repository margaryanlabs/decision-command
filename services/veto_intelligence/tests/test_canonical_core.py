from __future__ import annotations

import unittest
from datetime import datetime, timedelta, timezone

from veto_intelligence.canonical import (
    AssetClass,
    ContractType,
    InstrumentRegistry,
    MarketType,
    NormalizationState,
)


class CanonicalCoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.registry = InstrumentRegistry()
        self.now = datetime(2026, 8, 14, 12, 0, tzinfo=timezone.utc)

    def test_provider_aliases_resolve_to_same_canonical_identity(self) -> None:
        symbols = (
            ("binance", "BTCUSDT"),
            ("okx", "BTC-USDT-SWAP"),
            ("deribit", "BTC-PERPETUAL"),
        )
        rows = [
            self.registry.resolve(
                venue=venue,
                provider_symbol=symbol,
                market_type=MarketType.PERPETUAL,
            )
            for venue, symbol in symbols
        ]
        self.assertEqual({row.asset for row in rows}, {"BTC"})
        self.assertEqual({row.market_type for row in rows}, {MarketType.PERPETUAL})
        self.assertEqual(rows[0].canonical_id, rows[1].canonical_id)
        self.assertEqual(rows[2].quote_currency, "USD")
        self.assertTrue(all(row.contract_type is ContractType.LINEAR for row in rows))

    def test_gold_is_not_misclassified_as_crypto(self) -> None:
        row = self.registry.resolve(
            venue="cme",
            provider_symbol="GC",
            market_type=MarketType.FUTURE,
        )
        self.assertEqual(row.asset, "XAU")
        self.assertEqual(row.asset_class, AssetClass.COMMODITY)

    def test_unknown_symbol_fails_instead_of_guessing(self) -> None:
        with self.assertRaises(ValueError):
            self.registry.resolve(
                venue="unknown",
                provider_symbol="MYSTERY",
                market_type=MarketType.SPOT,
            )

    def test_normalizer_flags_duplicates_gaps_and_stale_events(self) -> None:
        instrument = self.registry.resolve(
            venue="binance",
            provider_symbol="ETHUSDT",
            market_type=MarketType.PERPETUAL,
        )
        state = NormalizationState(stale_after_seconds=5)
        first = state.normalize(
            provider="binance",
            venue="binance",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now,
            ingestion_timestamp=self.now,
            sequence_id=10,
            values={"price": 3_000.0, "size": 1.0},
        )
        duplicate = state.normalize(
            provider="binance",
            venue="binance",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now,
            ingestion_timestamp=self.now + timedelta(seconds=10),
            sequence_id=10,
            values={"price": 3_000.0, "size": 1.0},
        )
        gap = state.normalize(
            provider="binance",
            venue="binance",
            instrument=instrument,
            observation_type="trade",
            provider_timestamp=self.now + timedelta(seconds=1),
            ingestion_timestamp=self.now + timedelta(seconds=1),
            sequence_id=13,
            values={"price": 3_001.0, "size": 1.0},
        )
        self.assertFalse(first.quality_flags)
        self.assertIn("DUPLICATE_EVENT", duplicate.quality_flags)
        self.assertIn("STALE_EVENT", duplicate.quality_flags)
        self.assertIn("SEQUENCE_REWIND", duplicate.quality_flags)
        self.assertIn("SEQUENCE_GAP", gap.quality_flags)


if __name__ == "__main__":
    unittest.main()
