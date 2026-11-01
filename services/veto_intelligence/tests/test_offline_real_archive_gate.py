"""Pinned-source guard regression tests. Fixtures are synthetic, intentionally rejected."""
from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from test_offline_reproduce import build_archive
from veto_intelligence.offline_real_archive_gate import (
    ARCHIVE_ID, MANIFEST_BLOB_SHA1, SOURCE_PINS, _git_blob_sha1,
    verify_exact_original, main,
)


class TestPinnedRealArchive(unittest.TestCase):
    def test_source_pins_are_complete_independent_of_manifest(self):
        self.assertEqual(set(SOURCE_PINS), {"BTC", "ETH", "SOL"})
        self.assertEqual(ARCHIVE_ID, "2026-11-01T100000Z")
        self.assertEqual(len(MANIFEST_BLOB_SHA1), 40)
        for pin in SOURCE_PINS.values():
            self.assertEqual(len(pin.sha256), 64)
            self.assertEqual(len(pin.git_blob_sha1), 40)
            self.assertGreater(pin.bytes, 110000)

    def test_git_blob_hash_has_documented_git_semantics(self):
        example = b"hello\n"
        expected = hashlib.sha1(b"blob 6\x00hello\n").hexdigest()
        self.assertEqual(_git_blob_sha1(example), expected)

    def test_self_consistent_synthetic_archive_cannot_pass_real_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            build_archive(root, n=798)
            with self.assertRaisesRegex(ValueError, "PINNED_ORIGINAL_MANIFEST_MISMATCH"):
                verify_exact_original(root)
            self.assertEqual(main(["--archive-dir", str(root)]), 2)

    def test_empty_and_wrong_directory_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FileNotFoundError):
                verify_exact_original(tmp)
            self.assertEqual(main(["--archive-dir", tmp]), 2)

    def test_mutating_synthetic_manifest_cannot_bypass_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            meta = build_archive(root, n=798)
            meta["snapshot_cutoff_utc"] = "2026-11-01T10:00:00.000Z"
            meta["files"]["BTCUSDT"]["sha256"] = SOURCE_PINS["BTC"].sha256
            (root / "manifest.json").write_text(json.dumps(meta))
            with self.assertRaisesRegex(ValueError, "PINNED_ORIGINAL_MANIFEST_MISMATCH"):
                verify_exact_original(root)


if __name__ == "__main__":
    unittest.main()
