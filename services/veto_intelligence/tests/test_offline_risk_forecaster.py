"""Pure offline tests for VETO ZERO E2A-style research model; no live data."""
from __future__ import annotations

import json
import math
import tempfile
import types
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from veto_intelligence.offline_risk_forecaster import (
    EVENT_RULE, HOUR_MS, MODEL_VERSION, fit_model, forecast, read_candles,
    features, record_prediction, validate_model,
)

START = datetime(2026, 9, 1, tzinfo=timezone.utc)
N = 340


def fixture(offset=0, n=N):
    """Deterministic synthetic OHLCV, NOT recorded market history."""
    raw = []
    for i in range(n):
        close = 100 + offset + 1.2 * math.sin(i * .33 + offset) + 0.7 * math.sin(i * .08)
        opening = 100 + offset if i == 0 else float(raw[-1][4])
        high = max(opening, close) + .15
        low = min(opening, close) - .15
        timestamp = int(START.timestamp() * 1000) + i * HOUR_MS
        raw.append([timestamp, str(opening), str(high), str(low), str(close), "100", timestamp+HOUR_MS-1,
                    str(5e5 + i * 123 + offset), 0, 0, 0])
    return raw


class TestOfflineRisk(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.root = Path(cls.tmp.name)
        cls.input = cls.root / "sources"
        cls.input.mkdir()
        for symbol, offset in [("BTC", 0), ("ETH", 20), ("SOL", 60)]:
            (cls.input / f"{symbol}USDT.json").write_text(json.dumps(fixture(offset)), encoding="utf8")
        cls.cutoff = START + timedelta(hours=N)
        cls.wall = cls.cutoff + timedelta(minutes=10)
        cls.model = fit_model(cls.input, cutoff=cls.cutoff, now=cls.wall)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_train_local_three_assets_and_model_hash(self):
        m = self.model
        self.assertEqual(m["version"], MODEL_VERSION)
        self.assertEqual(m["training_examples"], 3 * (N - 25))
        self.assertFalse(m["scientifically_validated"])
        self.assertFalse(m["trading_enabled"])
        self.assertTrue(0 < m["training_event_rate"] < 1)
        validate_model(m)

    def test_prediction_now_and_only_closed_bars(self):
        bars, _ = read_candles(self.input / "BTCUSDT.json")
        pred = forecast(self.model, bars, now=self.wall)
        self.assertEqual(pred["event_definition"], EVENT_RULE)
        self.assertEqual(pred["asof"], self.cutoff.isoformat(timespec="milliseconds").replace("+00:00", "Z"))
        self.assertLessEqual(0, pred["probability"])
        self.assertLessEqual(pred["probability"], 1)
        self.assertEqual(pred["baseline"], self.model["training_event_rate"])
        self.assertEqual(pred["target"], (self.cutoff+timedelta(hours=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z"))

    def test_reject_incomplete_future_and_stale_data(self):
        bars, _ = read_candles(self.input / "BTCUSDT.json")
        with self.assertRaisesRegex(ValueError, "UNCLOSED"):
            forecast(self.model, bars, now=self.cutoff-timedelta(seconds=1))
        with self.assertRaisesRegex(ValueError, "STALE"):
            forecast(self.model, bars, now=self.cutoff+timedelta(hours=2))

    def test_untrusted_model_hash_does_not_score(self):
        bars, _ = read_candles(self.input / "BTCUSDT.json")
        edited = dict(self.model, training_event_rate=.95)
        with self.assertRaisesRegex(ValueError, "HASH"):
            forecast(edited, bars, now=self.wall)

    def test_malformed_gapped_duplicate_and_unsorted_rejected(self):
        records = fixture()
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "BTCUSDT.json"
            for broken in [records[:5], records[:25]+records[26:], records[:10]+records[9:],
                           records[:10]+records[11:12]+records[10:11]+records[12:]]:
                file.write_text(json.dumps(broken), encoding="utf8")
                with self.assertRaises(ValueError):
                    read_candles(file)

    def test_reject_provider_falsified_hourly_close_timestamp(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "BTCUSDT.json"
            bars = fixture()
            bars[23][6] += 1000  # Source claims inconsistent kline interval.
            file.write_text(json.dumps(bars), encoding="utf8")
            with self.assertRaisesRegex(ValueError, "INVALID_CANDLE_CLOSE_UTC"):
                read_candles(file)

    def test_invalid_price_and_volume_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "BTCUSDT.json"
            for index, value in [(2, "0"), (3, "20000"), (7, "NaN")]:
                bars = fixture()
                bars[34][index] = value
                file.write_text(json.dumps(bars), encoding="utf8")
                with self.assertRaises(ValueError):
                    read_candles(file)

    def test_source_window_uses_only_candles_through_current(self):
        bars, _ = read_candles(self.input / "BTCUSDT.json")
        x1, sigma1 = features(bars, len(bars)-1)
        changed = list(bars) + [bars[-1]]
        x2, sigma2 = features(changed, len(bars)-1)
        self.assertEqual(x1, x2)
        self.assertEqual(sigma1, sigma2)

    def test_training_rejects_cutoff_after_now(self):
        with self.assertRaisesRegex(ValueError, "TRAIN_CUTOFF"):
            fit_model(self.input, cutoff=self.wall+timedelta(hours=1), now=self.wall)

    def test_training_rejects_unclosed_bars_in_source(self):
        with self.assertRaisesRegex(ValueError, "FUTURE_OR_UNCLOSED"):
            fit_model(self.input, cutoff=self.cutoff-timedelta(hours=2), now=self.cutoff-timedelta(minutes=1))

    def test_model_uses_no_outcome_data_after_training_cutoff(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for symbol, offset in [("BTC", 0), ("ETH", 20), ("SOL", 60)]:
                data = fixture(offset, n=N+2)
                data[-2][4] = str(float(data[-2][4]) * 2.0)
                data[-2][2] = str(float(data[-2][4]) + 5.0)
                data[-1][4] = str(float(data[-1][4]) * .4)
                data[-1][3] = str(float(data[-1][4]) - 1.0)
                (root / f"{symbol}USDT.json").write_text(json.dumps(data), encoding="utf8")
            truncated_model = fit_model(root, cutoff=self.cutoff, now=self.cutoff+timedelta(hours=2))
            for field in ("training_examples", "training_event_rate", "feature_center", "feature_scale", "weights"):
                self.assertEqual(truncated_model[field], self.model[field])

    def test_wrong_symbol_source_archive_rejected_before_db_write(self):
        with self.assertRaisesRegex(ValueError, "FORECAST_SYMBOL_ARCHIVE_MISMATCH"):
            record_prediction(self.root / "evidence.sqlite", model=self.model,
                candles_path=self.input / "ETHUSDT.json", forecast_id="btc-mislabel",
                symbol="BTC", now=self.wall)

    def test_prediction_ledger_bridge_passes_actual_computed_probability(self):
        import sys
        ledger = types.ModuleType("veto_intelligence.offline_evidence_ledger")
        saved = {}
        class FakeDB:
            def close(self):
                saved["closed"] = True
        def fake_open(path):
            return FakeDB()
        def fake_write(db, **kwargs):
            saved.update(kwargs)
            return {"seq": 1, "type": "FORECAST"}
        ledger.open_ledger = fake_open
        ledger.record_forecast = fake_write
        with mock.patch.dict(sys.modules, {"veto_intelligence.offline_evidence_ledger": ledger}):
            result = record_prediction(self.root / "evidence.sqlite", model=self.model,
                candles_path=self.input / "BTCUSDT.json", forecast_id="btc-fixture-1", symbol="BTC", now=self.wall)
        self.assertEqual(saved["probability"], result["prediction"]["probability"])
        self.assertEqual(saved["baseline"], self.model["training_event_rate"])
        self.assertEqual(len(saved["source_sha256"]), 64)
        self.assertEqual(saved["target"], result["prediction"]["target"])
        self.assertTrue(saved["closed"])
        self.assertFalse(result["market_source_attested"])


if __name__ == "__main__":
    unittest.main()
