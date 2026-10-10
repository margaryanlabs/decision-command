"""E3.14 synthetic end-to-end scientific evidence pipeline smoke test.

This uses constructed labels/predictions only. It neither accesses market data
nor establishes that an actual holdout was preregistered or independently sealed.
"""
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_hypothesis_testing import label_forward_absolute_move
from research.financial_frontier_lab.e3_baseline_falsification import (
    constant_base_rate_baseline,
)
from research.financial_frontier_lab.e3_experiment_orchestrator import (
    freeze_protocol, run_registered_comparison,
)
from research.financial_frontier_lab.e3_evidence_ledger import (
    append_evidence, verify_ledger, publication_gate,
)


class TestE3EndToEnd(unittest.TestCase):
    def test_synthetic_pipeline_never_promotes_to_discovery(self):
        rows = [
            {"timestamp_utc": f"2026-01-01T00:{i:02d}:00Z",
             "mid": 100 + (i % 4) * 2,
             "imbalance": .8 if i % 2 else .1,
             "spread_bps": 10}
            for i in range(20)
        ]
        labeled = label_forward_absolute_move(rows, horizon=1, threshold=.01)
        self.assertEqual(len(labeled), 19)
        # Synthetic training and evaluation partitions are disjoint by index.
        train, evaluation = labeled[:9], labeled[9:]
        events = [x["event"] for x in evaluation]
        baseline = constant_base_rate_baseline([x["event"] for x in train], len(events))
        candidate = [.7 if abs(x["imbalance"]) >= .5 else .3 for x in evaluation]
        spec = {
            "experiment_id": "E3-SYNTHETIC-SMOKE",
            "hypothesis": "Synthetic imbalance may flag absolute move",
            "dataset_sha256": "a" * 64,
            "code_commit": "synthetic-fixture-not-a-real-commit",
            "holdout_id": "synthetic-evaluation",
            "horizon": 1, "threshold": .01, "imbalance_cutoff": .5,
            "block_length": 2, "replications": 100, "seed": 42,
            "baseline_id": "train-only-base-rate",
        }
        registration = freeze_protocol(spec)
        report = run_registered_comparison(
            registration, events=events, candidate=candidate,
            baseline=baseline, dataset_sha256="a" * 64,
            holdout_id="synthetic-evaluation")
        self.assertFalse(report["scientific_discovery"])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "evidence.jsonl"
            entry = append_evidence(path, {
                "experiment_id": spec["experiment_id"],
                "protocol_sha256": registration["protocol_sha256"],
                "result_status": report["result"]["falsification_status"],
            })
            self.assertEqual(verify_ledger(path)["entries"], 1)
            gate = publication_gate(entry, independent_replication_verified=True)
            self.assertFalse(gate["publication_approved"])
            self.assertFalse(gate["scientific_discovery"])


if __name__ == "__main__":
    unittest.main()
