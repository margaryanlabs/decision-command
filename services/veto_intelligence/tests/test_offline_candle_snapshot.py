"""VETO ZERO public-source download contract tests; all fixtures are synthetic."""
from __future__ import annotations
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from veto_intelligence.offline_candle_snapshot import fetch_snapshot, main
from test_offline_risk_forecaster import fixture, START, N

class Response:
    def __init__(self, payload):
        self.payload = payload
    def __enter__(self):
        return self
    def __exit__(self, *args):
        pass
    def read(self, maxbytes):
        return self.payload[:maxbytes]

class TestPublicSnapshot(unittest.TestCase):
    def setUp(self):
        self.wall = START + timedelta(hours=N, minutes=10)
        self.rows = fixture()

    def fetch(self, records, **kwargs):
        return fetch_snapshot("BTC", limit=500, now=self.wall,
                              transport=lambda req, timeout: Response(json.dumps(records).encode()), **kwargs)

    def test_only_closed_hourly_bars_are_saved(self):
        data = self.fetch(self.rows)
        self.assertEqual(len(json.loads(data)), N)

    def test_fresh_forming_last_candle_is_dropped(self):
        new = fixture(n=N+1)
        saved = json.loads(self.fetch(new))
        self.assertEqual(len(saved), N)

    def test_future_candle_in_middle_is_rejected(self):
        bad = fixture(n=N+2)
        with self.assertRaisesRegex(ValueError, "UNCLOSED"):
            self.fetch(bad)

    def test_provider_close_timestamp_must_match_one_hour_duration(self):
        records = fixture()
        records[25][6] += 2000
        with self.assertRaisesRegex(ValueError, "INVALID_CANDLE_CLOSE_UTC"):
            self.fetch(records)

    def test_missing_candle_is_rejected(self):
        bad = self.rows[:15] + self.rows[16:]
        with self.assertRaisesRegex(ValueError, "GAPPED"):
            self.fetch(bad)

    def test_archive_save_uses_exclusive_new_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "new-snapshot"
            payload = json.dumps(self.rows).encode()
            with patch("veto_intelligence.offline_candle_snapshot.fetch_snapshot", return_value=payload):
                self.assertEqual(main(["--out-dir", str(target)]), 0)
                self.assertEqual(sorted(p.name for p in target.iterdir()),
                                 ["BTCUSDT.json", "ETHUSDT.json", "SOLUSDT.json", "capture_receipt.json"])
                receipt = json.loads((target / "capture_receipt.json").read_text())
                self.assertTrue(receipt["complete"])
                self.assertFalse(receipt["exchange_attested"])
                self.assertEqual(receipt["closed_bars_each"], len(self.rows))
                # No file can be overwritten or appended by a second invocation.
                self.assertEqual(main(["--out-dir", str(target)]), 2)
                self.assertEqual((target / "BTCUSDT.json").read_bytes(), payload)

    def test_cross_asset_clock_mismatch_is_refused_before_any_file_is_written(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "new-snapshot"
            first = json.dumps(fixture()).encode()
            shifted = fixture()
            for bar in shifted:
                bar[0] += 3600000
                bar[6] += 3600000
            second = json.dumps(shifted).encode()
            with patch("veto_intelligence.offline_candle_snapshot.fetch_snapshot",
                       side_effect=[first, second, first]):
                self.assertEqual(main(["--out-dir", str(target)]), 2)
            self.assertFalse(target.exists())

    def test_rollback_when_middle_asset_file_write_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "new-snapshot"
            original_open = Path.open
            def fail_eth(self, *args, **kwargs):
                if self.name == "ETHUSDT.json":
                    raise OSError("Synthetic disk write failure")
                return original_open(self, *args, **kwargs)
            with patch("veto_intelligence.offline_candle_snapshot.fetch_snapshot", return_value=b"[]"):
                with patch.object(Path, "open", fail_eth):
                    self.assertEqual(main(["--out-dir", str(target)]), 2)
            self.assertFalse(target.exists(), "partial research archive must be removed")

    def test_no_other_symbol_or_small_limit(self):
        with self.assertRaises(ValueError):
            fetch_snapshot("XAU", transport=lambda req, timeout: Response(b"[]"))
        with self.assertRaises(ValueError):
            fetch_snapshot("BTC", limit=20, transport=lambda req, timeout: Response(b"[]"))

if __name__ == "__main__":
    unittest.main()
