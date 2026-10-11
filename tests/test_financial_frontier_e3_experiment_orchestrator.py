"""Synthetic experiment orchestration tests; not independent verification."""
import tempfile
import unittest
from pathlib import Path

from research.financial_frontier_lab.e3_experiment_orchestrator import (
    ExperimentError, freeze_protocol, run_registered_comparison, save_registration,
)


class TestExperimentOrchestrator(unittest.TestCase):
    def setUp(self):
        self.spec = dict(experiment_id="synthetic-e3", hypothesis="synthetic",
            dataset_sha256="a" * 64, code_commit="fake-sha", holdout_id="fake-oos",
            horizon=2, threshold=.02, imbalance_cutoff=.5,
            block_length=2, replications=100, seed=42, baseline_id="base-rate")

    def test_deterministic_digest(self):
        self.assertEqual(freeze_protocol(self.spec)["protocol_sha256"],
                         freeze_protocol(dict(reversed(list(self.spec.items()))))["protocol_sha256"])

    def test_local_comparison_never_confirms_discovery(self):
        reg = freeze_protocol(self.spec)
        out = run_registered_comparison(reg, events=[0, 1, 0, 1],
            candidate=[.1, .9, .1, .9], baseline=[.5] * 4,
            dataset_sha256="a" * 64, holdout_id="fake-oos")
        self.assertFalse(out["scientific_discovery"])
        self.assertFalse(out["sealed_holdout_verified"])

    def test_mutated_protocol_rejected(self):
        reg = freeze_protocol(self.spec)
        reg["spec"] = dict(self.spec, horizon=3)
        with self.assertRaises(ExperimentError):
            run_registered_comparison(reg, events=[0] * 4,
                candidate=[.1] * 4, baseline=[.5] * 4,
                dataset_sha256="a" * 64, holdout_id="fake-oos")

    def test_wrong_holdout_rejected(self):
        with self.assertRaises(ExperimentError):
            run_registered_comparison(freeze_protocol(self.spec),
                events=[0] * 4, candidate=[.1] * 4, baseline=[.5] * 4,
                dataset_sha256="a" * 64, holdout_id="wrong")

    def test_create_only_registration(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "registration.json"
            save_registration(path, self.spec)
            with self.assertRaises(FileExistsError):
                save_registration(path, self.spec)

    def test_missing_required_field(self):
        del self.spec["holdout_id"]
        with self.assertRaises(ExperimentError):
            freeze_protocol(self.spec)


if __name__ == "__main__":
    unittest.main()
