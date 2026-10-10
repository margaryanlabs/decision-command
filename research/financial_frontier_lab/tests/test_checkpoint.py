"""Research checkpoint e2e and adversarial tests; no external services."""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
import zipfile

from research.financial_frontier_lab.checkpoint import (
    create_checkpoint, restore_checkpoint,
)
from research.financial_frontier_lab.engine import Registry, Bar
from research.financial_frontier_lab.source_archive import freeze_source
from test_lab import bars


class ScientificCheckpointTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / "original"
        self.home.mkdir()
        registry = Registry(self.home / "registry.sqlite3")
        registry.seed()
        registry.con.close()
        (self.home / "missions").mkdir()
        (self.home / "missions" / ("a" * 64 + ".json")).write_text(
            json.dumps({"safe": "EXPLORATORY_NOT_DISCOVERY"}))
        (self.home / "scientific-memory").mkdir()
        (self.home / "scientific-memory" / ("b" * 64 + ".json")).write_text(
            '{"authority":"RESEARCH_ONLY"}')
        self.archive = self.root / "frontier.zip"
        self.dest = self.root / "restored"

    def test_complete_archive_preserves_real_sqlite_and_scientific_files(self):
        (self.home / "agent-reviews").mkdir()
        (self.home / "agent-reviews" / "secret.json").write_text("UNREVIEWED_PRIVATE_LLM_TEXT")
        result = create_checkpoint(self.home, self.archive)
        self.assertEqual(result["status"], "PRIVATE_RESEARCH_CHECKPOINT_CREATED")
        with zipfile.ZipFile(self.archive) as archive:
            names = archive.namelist()
            self.assertIn("registry.sqlite3", names)
            self.assertIn("missions/" + "a" * 64 + ".json", names)
            self.assertNotIn("agent-reviews/secret.json", names)
            self.assertNotIn("secret.json", names)
        restored = restore_checkpoint(self.archive, self.dest)
        self.assertEqual(restored["status"], "PRIVATE_RESEARCH_CHECKPOINT_RESTORED")
        con = sqlite3.connect(self.dest / "registry.sqlite3")
        try:
            self.assertGreaterEqual(con.execute("SELECT count(*) FROM hypotheses").fetchone()[0], 2)
        finally:
            con.close()
        self.assertEqual((self.dest / "scientific-memory" / ("b" * 64 + ".json")).read_text(),
                         '{"authority":"RESEARCH_ONLY"}')
        self.assertFalse((self.dest / "agent-reviews").exists())
        with self.assertRaisesRegex(ValueError, "over any existing"):
            restore_checkpoint(self.archive, self.dest)
        with self.assertRaisesRegex(ValueError, "overwrite"):
            create_checkpoint(self.home, self.archive)

    def test_modified_payload_is_detected_and_no_partial_directory_created(self):
        create_checkpoint(self.home, self.archive)
        with zipfile.ZipFile(self.archive, "r") as zf:
            files = {name: zf.read(name) for name in zf.namelist()}
        files["missions/" + "a" * 64 + ".json"] = b'{"malicious":"tampered"}'
        fake = self.root / "altered.zip"
        with zipfile.ZipFile(fake, "w", zipfile.ZIP_DEFLATED) as writer:
            for path, data in files.items():
                writer.writestr(path, data)
        with self.assertRaisesRegex(ValueError, "checksum mismatch"):
            restore_checkpoint(fake, self.dest)
        self.assertFalse(self.dest.exists())

    def test_zip_traversal_and_unlisted_archive_members_are_blocked(self):
        create_checkpoint(self.home, self.archive)
        with zipfile.ZipFile(self.archive) as source:
            contents = {name: source.read(name) for name in source.namelist()}
        fake = self.root / "traversal.zip"
        with zipfile.ZipFile(fake, "w", zipfile.ZIP_DEFLATED) as writer:
            for name, data in contents.items():
                writer.writestr(name, data)
            writer.writestr("../secrets.env", "PRIVATE")
        with self.assertRaisesRegex(ValueError, "Unapproved scientific archive path"):
            restore_checkpoint(fake, self.dest)
        self.assertFalse((self.root / "secrets.env").exists())
        self.assertFalse(self.dest.exists())

    def test_consistent_sqlite_snapshot_in_wal_mode(self):
        db = self.home / "registry.sqlite3"
        active = sqlite3.connect(db)
        active.execute("PRAGMA journal_mode=WAL")
        active.execute("CREATE TABLE IF NOT EXISTS test_wal_history (value TEXT)")
        with active:
            active.execute("INSERT INTO test_wal_history(value) VALUES ('committed_in_WAL')")
        try:
            create_checkpoint(self.home, self.archive)
        finally:
            active.close()
        restore_checkpoint(self.archive, self.dest)
        read = sqlite3.connect(self.dest / "registry.sqlite3")
        try:
            self.assertEqual(read.execute("SELECT value FROM test_wal_history").fetchone()[0],
                             "committed_in_WAL")
        finally:
            read.close()

    def test_frozen_raw_csv_survives_cross_runner_checkpoint(self):
        csv_path = self.home / "binance_futures_BTCUSDT_15m.csv"
        with csv_path.open("w", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(Bar.__dataclass_fields__)
            for row in bars(320):
                writer.writerow([getattr(row, field) for field in Bar.__dataclass_fields__])
        sha = hashlib.sha256(csv_path.read_bytes()).hexdigest()
        freeze_source(self.home, "BTCUSDT", sha)
        create_checkpoint(self.home, self.archive)
        restore_checkpoint(self.archive, self.dest)
        immutable = self.dest / "datasets" / (sha + ".csv")
        self.assertTrue(immutable.is_file())
        self.assertEqual(hashlib.sha256(immutable.read_bytes()).hexdigest(), sha)

    def test_symlinks_and_missing_evidence_fail_closed(self):
        (self.home / "cycles").mkdir()
        (self.home / "cycles" / "stolen.json").symlink_to(self.home / "registry.sqlite3")
        with self.assertRaisesRegex(ValueError, "Invalid research checkpoint source"):
            create_checkpoint(self.home, self.archive)
        self.assertFalse(self.archive.exists())

    def test_deterministic_manifest_research_only(self):
        create_checkpoint(self.home, self.archive)
        with zipfile.ZipFile(self.archive) as reader:
            manifest = json.loads(reader.read("manifest.json"))
        self.assertEqual(manifest["productionAdmission"], "BLOCKED")
        self.assertEqual(manifest["scientificDiscoveries"], [])
        self.assertFalse(manifest["independentReplication"])
        self.assertEqual(manifest["version"], "financial-frontier-checkpoint-v0.8")


if __name__ == "__main__":
    unittest.main()
