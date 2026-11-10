#!/usr/bin/env python3
"""Unit tests of V118 archival integrity; no live Supabase network calls."""
import importlib.util
import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch

FILE = Path(__file__).with_name("veto_paper_checkpoint_v118.py")
SPEC = importlib.util.spec_from_file_location("veto_paper_checkpoint_v118", FILE)
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)
RUN = "0b78941c-c8d0-4562-8dd0-82c2eb646a40"


def snapshot(seq=5, hash_char="a", captured=None):
    return {
        "schema_version": 1,
        "type": "VETO_PUBLIC_PAPER_HEADS_V118",
        "scope": "PUBLIC_OBSERVERS_ONLY",
        "source": "Supabase VETO public Paper audit chain",
        "captured_at_utc": captured or datetime.now(timezone.utc).isoformat(),
        "independent_immutable_archive": False,
        "current_head_only": True,
        "run_count": 1,
        "runs": [{
            "run_id": RUN,
            "symbol": "BTC",
            "strategy": "MOMENTUM",
            "head_sequence": seq,
            "head_sha256": hash_char * 64,
            "execution_policy_sha256": "b" * 64,
            "evaluator_source_tag": "e4502f767cdf",
            "head_recorded_at": datetime.now(timezone.utc).isoformat(),
        }],
    }


class VetoCheckpointTests(unittest.TestCase):
    def test_strict_public_scope_prevents_leaking_private_data(self):
        s = snapshot()
        self.assertEqual(mod.validate_snapshot(s)["scope"], "PUBLIC_OBSERVERS_ONLY")
        s["scope"] = "ALL_USERS"
        with self.assertRaises(mod.CheckpointError):
            mod.validate_snapshot(s)

    def test_reject_wrong_hash_and_duplicate_runs(self):
        s = snapshot()
        s["runs"][0]["head_sha256"] = "!" * 64
        with self.assertRaises(mod.CheckpointError):
            mod.validate_snapshot(s)
        s = snapshot()
        s["runs"].append(s["runs"][0].copy())
        s["run_count"] = 2
        with self.assertRaises(mod.CheckpointError):
            mod.validate_snapshot(s)

    def test_timestamp_must_be_fresh_and_never_future(self):
        s = snapshot(captured=(datetime.now(timezone.utc) - timedelta(hours=1)).isoformat())
        with self.assertRaises(mod.CheckpointError):
            mod.validate_snapshot(s, datetime.now(timezone.utc))

    def test_previous_anchor_must_match_the_historical_sequence(self):
        old = snapshot(seq=5, hash_char="a",
                       captured=(datetime.now(timezone.utc) - timedelta(hours=1)).isoformat())
        new = snapshot(seq=6, hash_char="c")
        with patch.object(mod, "fetch_json", return_value={
            "schema_version": 1, "type": "VETO_PUBLIC_PAPER_ANCHOR_V118",
            "run_id": RUN, "seq": 5, "found": True, "event_hash": "a"*64,
        }) as fn:
            mod.verify_prior_anchors(old, new)
            self.assertIn("seq=5", fn.call_args.args[0])
        with patch.object(mod, "fetch_json", return_value={
            "schema_version": 1, "type": "VETO_PUBLIC_PAPER_ANCHOR_V118",
            "run_id": RUN, "seq": 5, "found": True, "event_hash": "d"*64,
        }):
            with self.assertRaisesRegex(mod.CheckpointError, "PREVIOUS_ANCHOR_CHANGED"):
                mod.verify_prior_anchors(old, new)

    def test_rollback_or_rewrite_is_blocked(self):
        old = snapshot(seq=5, hash_char="a",
                       captured=(datetime.now(timezone.utc) - timedelta(hours=1)).isoformat())
        with self.assertRaisesRegex(mod.CheckpointError, "CHAIN_ROLLBACK"):
            mod.verify_prior_anchors(old, snapshot(seq=4, hash_char="b"))
        with self.assertRaisesRegex(mod.CheckpointError, "CHAIN_HEAD_REWRITTEN"):
            mod.verify_prior_anchors(old, snapshot(seq=5, hash_char="b"))

    def test_fail_closed_no_partial_checkpoint_created(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            previous = snapshot(seq=5, captured=(datetime.now(timezone.utc) -
                                                 timedelta(minutes=30)).isoformat())
            (folder / "20261110T000000Z.json").write_text(json.dumps(previous))
            with patch.object(mod, "fetch_json", side_effect=[
                snapshot(seq=7),
                {"schema_version": 1, "type": "VETO_PUBLIC_PAPER_ANCHOR_V118",
                 "run_id": RUN, "seq": 5, "found": False, "event_hash": None},
            ]):
                with self.assertRaises(mod.CheckpointError):
                    mod.archive_snapshot(directory=folder)
            self.assertEqual(len(list(folder.glob("*.json"))), 1)

    def test_first_snapshot_saved_without_secrets(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            value = snapshot()
            with patch.object(mod, "fetch_json", return_value=value):
                path = mod.archive_snapshot(directory=folder)
                self.assertTrue(path.is_file())
                saved = json.loads(path.read_text())
                self.assertEqual(saved["runs"][0]["run_id"], RUN)
                self.assertNotIn("SERVICE_ROLE", path.read_text())

    def test_dry_run_never_creates_file(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            with patch.object(mod, "fetch_json", return_value=snapshot()):
                mod.archive_snapshot(directory=folder, dry_run=True)
            self.assertEqual(list(folder.glob("*.json")), [])

if __name__ == "__main__":
    unittest.main()
