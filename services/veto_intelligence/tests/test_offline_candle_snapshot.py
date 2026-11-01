"""VETO ZERO public-source download contract tests; all fixtures are synthetic."""
from __future__ import annotations
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from veto_intelligence.offline_candle_snapshot import fetch_snapshot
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

    def test_missing_candle_is_rejected(self):
        bad = self.rows[:15] + self.rows[16:]
        with self.assertRaisesRegex(ValueError, "GAPPED"):
            self.fetch(bad)

    def test_no_other_symbol_or_small_limit(self):
        with self.assertRaises(ValueError):
            fetch_snapshot("XAU", transport=lambda req, timeout: Response(b"[]"))
        with self.assertRaises(ValueError):
            fetch_snapshot("BTC", limit=20, transport=lambda req, timeout: Response(b"[]"))

if __name__ == "__main__":
    unittest.main()
