"""Frozen raw-manifest integrity tests; all test market data are synthetic."""
from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from test_offline_risk_forecaster import START, fixture
from veto_intelligence.offline_reproduce import frozen_source_check, reproduce


def build_archive(folder: Path, *, n: int = 620):
    manifest = {"schema": "veto-zero-closed-historical-benchmark-v1",
                "frozen_universe": ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
                "snapshot_cutoff_utc": (START + timedelta(hours=n)).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
                "source_archive_attestation": "NONE_PUBLIC_API_UNATTESTED",
                "scientific_validated": False, "profitability_claim": False, "files": {}}
    for name, offset in (("BTCUSDT", 0), ("ETHUSDT", 20), ("SOLUSDT", 60)):
        data = json.dumps(fixture(offset, n=n)) + "\n"
        file = folder / (name + ".json")
        file.write_text(data)
        manifest["files"][name] = {"symbol": name, "count": n,
            "first_open_utc": START.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "last_close_utc": manifest["snapshot_cutoff_utc"],
            "sha256": hashlib.sha256(data.encode()).hexdigest(), "bytes": len(data.encode())}
    (folder / "manifest.json").write_text(json.dumps(manifest) + "\n")
    return manifest


class TestFrozenReproduce(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        self.manifest = build_archive(self.folder)

    def rewrite_manifest(self):
        (self.folder / "manifest.json").write_text(json.dumps(self.manifest) + "\n")

    def test_validated_manifest_and_all_three_aligned_hashes(self):
        receipt = frozen_source_check(self.folder)
        self.assertTrue(receipt["historical_archive_verified_locally"])
        self.assertFalse(receipt["source_attested"])
        self.assertEqual(receipt["aligned_closed_bars_each"], 620)
        self.assertEqual(len(receipt["manifest_sha256"]), 64)

    def test_tampered_source_bytes_rejected_before_training(self):
        file = self.folder / "BTCUSDT.json"
        file.write_bytes(file.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "FROZEN_SOURCE_HASH_MISMATCH"):
            frozen_source_check(self.folder)

    def test_wrong_counts_and_clock_borders_rejected(self):
        self.manifest["files"]["ETHUSDT"]["count"] = 619
        self.rewrite_manifest()
        with self.assertRaisesRegex(ValueError, "ROW_COUNT"):
            frozen_source_check(self.folder)
        self.manifest["files"]["ETHUSDT"]["count"] = 620
        self.manifest["files"]["ETHUSDT"]["last_close_utc"] = "2026-01-01T00:00:00.000Z"
        self.rewrite_manifest()
        with self.assertRaisesRegex(ValueError, "CLOCK_BOUNDS"):
            frozen_source_check(self.folder)

    def test_cutoff_cannot_precede_last_closed_candle(self):
        self.manifest["snapshot_cutoff_utc"] = (START + timedelta(hours=619)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        self.rewrite_manifest()
        with self.assertRaisesRegex(ValueError, "SOURCE_AFTER_FROZEN_CUTOFF"):
            frozen_source_check(self.folder)

    def test_false_attestation_claim_rejected(self):
        self.manifest["source_archive_attestation"] = "EXCHANGE_SIGNED"
        self.rewrite_manifest()
        with self.assertRaisesRegex(ValueError, "ATTESTATION_CLAIM"):
            frozen_source_check(self.folder)

    def test_real_python_engine_executes_on_frozen_synthetic_fixture(self):
        report = reproduce(self.folder, draws=100, now=START + timedelta(hours=621))
        self.assertEqual(report["execution_engine"], "PYTHON_STANDARD_LIBRARY")
        self.assertEqual(report["evaluation"]["split"]["test_rows"], 3 * (620 - 1 - int(620 * .8)))
        self.assertEqual({key + "USDT": value for key, value in report["evaluation"]["inputs_sha256"].items()},
                         report["input"]["source_sha256"])
        self.assertFalse(report["validated_alpha"])


if __name__ == "__main__":
    unittest.main()
