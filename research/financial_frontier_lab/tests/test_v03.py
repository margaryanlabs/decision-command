"""V0.3 offline scientific invariants; synthetic book records are NOT market proof."""
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from research.financial_frontier_lab.dashboard import export_dashboard
from research.financial_frontier_lab.engine import Registry
from research.financial_frontier_lab.l2_replay import audit_file, reconstruct
from research.financial_frontier_lab.scientists import PanelBudget, review_cycle


class ResearchV03Tests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)

    def archive(self):
        rows = [
            {"type": "snapshot", "symbol": "BTCUSDT", "E": 3000, "lastUpdateId": 10,
             "bids": [["99.90", "5"], ["99.80", "3"]],
             "asks": [["100.10", "5"], ["100.20", "3"]]},
            {"type": "diff", "s": "BTCUSDT", "E": 1000, "U": 9, "u": 11, "pu": 8,
             "b": [["99.90", "6"]], "a": []},
            {"type": "diff", "s": "BTCUSDT", "E": 1200, "U": 12, "u": 12, "pu": 11,
             "b": [], "a": [["100.10", "0"], ["100.15", "2"]]},
            {"type": "diff", "s": "BTCUSDT", "E": 1400, "U": 13, "u": 13, "pu": 12,
             "b": [["99.85", "3"]], "a": []},
        ]
        path = self.home / "book.jsonl"
        path.write_text("\n".join(json.dumps(row) for row in rows) + "\n")
        return path, rows

    def test_snapshot_plus_buffered_historical_diffs_are_locally_reconstructed(self):
        path, _ = self.archive()
        report, frames = reconstruct(path, symbol="BTCUSDT")
        self.assertEqual(report["applied_events"], 3)
        self.assertEqual(report["last_update_id"], 13)
        self.assertEqual(report["production_admission"], "BLOCKED")
        self.assertNotIn((100.10, 5.0), frames[-1].asks)
        self.assertFalse(audit_file(path, symbol="BTCUSDT")["predictive_E1_validated"])

    def test_wrong_symbol_missing_diff_and_crossed_book_fail_closed(self):
        path, rows = self.archive()
        with self.assertRaises(ValueError):
            reconstruct(path, symbol="ETHUSDT")
        rows[2]["pu"] = 999
        path.write_text("\n".join(json.dumps(row) for row in rows))
        with self.assertRaisesRegex(ValueError, "Broken pu"):
            reconstruct(path, symbol="BTCUSDT")
        _, rows = self.archive()
        rows[1]["b"] = [["100.30", "1"]]
        path.write_text("\n".join(json.dumps(row) for row in rows))
        with self.assertRaisesRegex(ValueError, "crossed"):
            reconstruct(path, symbol="BTCUSDT")

    def test_dashboard_does_not_fabricate_activity_or_embed_script(self):
        out = self.home / "dashboard.html"
        data = export_dashboard(self.home / "uninitialized", out)
        self.assertEqual(data["confirmed_discoveries"], 0)
        self.assertIn("Research Command Center", out.read_text())
        registry = Registry(self.home / "active" / "registry.sqlite3")
        registry.seed()
        with registry.con:
            registry.con.execute("UPDATE hypotheses SET title=? WHERE id=?", (
                "</script><script>alert(1)</script>", "FF-E1A-20261010"))
        registry.con.close()
        export_dashboard(self.home / "active", out)
        page = out.read_text()
        self.assertNotIn("</script><script>alert", page)
        self.assertIn("\\u003cscript", page)

    def test_paid_scientists_never_run_without_explicit_permission(self):
        cycle = {"scientific_authority": "RESEARCH_ONLY",
                 "production_decision": "BLOCKED", "cycle_id": "synthetic",
                 "evidence": {"actual_results": {"delta": 0}, "negative_controls": {}},
                 "proposed_next_question": {"question": "Test a null"},
                 "limitations": ["Only synthetic data"]}
        with patch("urllib.request.urlopen", side_effect=AssertionError("network must not run")):
            with self.assertRaisesRegex(ValueError, "explicit"):
                review_cycle(cycle, model="test/model", approved=False, key="test")
            with self.assertRaisesRegex(ValueError, "max_calls"):
                review_cycle(cycle, model="test/model", approved=True,
                             budget=PanelBudget(max_calls=4), key="test")


if __name__ == "__main__":
    unittest.main()
