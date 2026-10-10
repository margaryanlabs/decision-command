"""Research-only real code tests on deterministic SYNTHETIC observations."""
import csv
import json
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

from research.financial_frontier_lab.autonomy import CycleBudget, CycleLedger, _controls, run_cycle
from research.financial_frontier_lab.engine import Registry, run_e1a
from test_lab import bars


class AutonomousLabTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.csv = self.root / "SYNTHETIC_NOT_MARKET_DATA.csv"
        with self.csv.open("w", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["open_ms", "open", "high", "low", "close", "volume", "taker_buy_base"])
            for r in bars():
                writer.writerow([r.open_ms, r.open, r.high, r.low, r.close, r.volume, r.taker_buy_base])
        self.home = self.root / "research_only"

    def test_cycle_is_bounded_and_persists_proposal_without_claiming_discovery(self):
        first = run_cycle(self.csv, source="SYNTHETIC_TEST_ONLY", home=self.home,
                          budget=CycleBudget(max_negative_controls=2))
        self.assertEqual(first["production_decision"], "BLOCKED")
        self.assertEqual(first["scientific_authority"], "RESEARCH_ONLY")
        self.assertEqual(first["discoveries"], [])
        self.assertTrue(first["proposed_next_question"]["approval_required"])
        self.assertEqual(first["proposed_next_question"]["novelty"], "NOT_VERIFIED")
        self.assertEqual(len(first["evidence"]["negative_controls"]["misaligned_variants"]), 2)
        self.assertFalse(first["idempotent_replay"])
        registry = Registry(self.home / "registry.sqlite3")
        ledger = CycleLedger(registry.con)
        self.assertEqual(len(ledger.status()["completed_cycles"]), 1)
        self.assertEqual(len(ledger.status()["proposed_questions"]), 1)
        registry.con.close()
        on_disk = json.loads((self.home / "cycles" / (first["cycle_id"] + ".json")).read_text())
        self.assertEqual(on_disk["cycle_id"], first["cycle_id"])

    def test_identical_cycle_is_replayed_from_ledger_without_retraining(self):
        a = run_cycle(self.csv, source="SYNTHETIC", home=self.home, budget=CycleBudget(max_negative_controls=1))
        with patch("research.financial_frontier_lab.autonomy.run_e1a", side_effect=AssertionError("retraining")):
            b = run_cycle(self.csv, source="SYNTHETIC", home=self.home, budget=CycleBudget(max_negative_controls=1))
        self.assertEqual(a["cycle_id"], b["cycle_id"])
        self.assertTrue(b["idempotent_replay"])

    def test_budget_fail_closed_and_no_scientific_writes(self):
        invalid = [
            CycleBudget(max_experiments=2), CycleBudget(max_external_requests=1),
            CycleBudget(max_llm_calls=1), CycleBudget(max_trade_actions=1),
            CycleBudget(max_negative_controls=0),
        ]
        for b in invalid:
            with self.subTest(b=b), self.assertRaises(ValueError):
                run_cycle(self.csv, source="SYNTHETIC", home=self.home, budget=b)
        self.assertFalse(self.home.exists())

    def test_corrupt_market_bar_fails_and_never_proposes_science(self):
        raw = self.csv.read_text()
        self.csv.write_text(raw.replace("900000,", "900001,", 1))
        with self.assertRaises(ValueError):
            run_cycle(self.csv, source="SYNTHETIC", home=self.home)
        self.assertFalse(self.home.exists())

    def test_negative_controls_are_deterministic_and_not_p_values(self):
        one = _controls(bars(), 3)
        self.assertEqual(one, _controls(bars(), 3))
        self.assertEqual(len(one["misaligned_variants"]), 3)
        self.assertIn("do not supply a p-value", one["interpretation"])


if __name__ == "__main__":
    unittest.main()
