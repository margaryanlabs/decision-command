"""Offline unit tests: independent grounded finance benchmark."""
import copy
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.finance_benchmark import evaluate_finance_benchmark


def fixtures():
    case = {"case_id":"MACRO_1","domain":"MACRO","as_of_ms":3000,
            "sources":[{"source_hash":"a"*64,"available_at_ms":1000}],
            "gold_facts":[{"fact_id":"CPI_OBSERVED","source_hash":"a"*64}]}
    output = {"model_id":"VETO_V1","case_id":"MACRO_1","action":"RESEARCH",
              "claims":[{"fact_id":"CPI_OBSERVED","source_hash":"a"*64}]}
    return [case], [output]


class FinanceBenchmark(unittest.TestCase):
    def test_correct_grounded_fact_scores_one(self):
        cases, outputs = fixtures()
        report = evaluate_finance_benchmark(cases, outputs)
        self.assertEqual(report["quality_claim"], "NOT_ESTABLISHED")
        self.assertEqual(report["models"][0]["metrics"]["gold_fact_recall"], 1)
        self.assertEqual(report["models"][0]["metrics"]["grounded_claim_precision"], 1)
        self.assertEqual(report["models"][0]["coverage"], "EXPLORATORY")
        self.assertFalse(report["models"][0]["trading_approval"])

    def test_wrong_citation_cannot_score(self):
        cases, outputs = fixtures()
        outputs[0]["claims"][0]["source_hash"] = "b"*64
        row = evaluate_finance_benchmark(cases, outputs)["models"][0]["metrics"]
        self.assertEqual(row["grounded_claim_precision"], 0)
        self.assertEqual(row["unsupported_claims"], 1)

    def test_repetition_does_not_count_twice(self):
        cases, outputs = fixtures()
        outputs[0]["claims"] *= 2
        row = evaluate_finance_benchmark(cases, outputs)["models"][0]["metrics"]
        self.assertEqual(row["gold_fact_recall"], 1)
        self.assertEqual(row["grounded_claim_precision"], 0.5)

    def test_missing_facts_penalized(self):
        cases, outputs = fixtures()
        outputs[0]["claims"] = []
        row = evaluate_finance_benchmark(cases, outputs)["models"][0]["metrics"]
        self.assertEqual(row["missing_gold_facts"], 1)
        self.assertEqual(row["gold_fact_recall"], 0)

    def test_future_news_is_rejected(self):
        cases, outputs = fixtures()
        cases[0]["sources"][0]["available_at_ms"] = 4000
        with self.assertRaisesRegex(ValueError,"future source leakage"):
            evaluate_finance_benchmark(cases, outputs)

    def test_training_contamination_hash_is_rejected(self):
        cases, outputs = fixtures()
        clean = evaluate_finance_benchmark(cases,outputs)
        with self.assertRaisesRegex(ValueError, "training and evaluation"):
            evaluate_finance_benchmark(cases,outputs,train_dataset_hashes=[clean["suite_hash"]])

    def test_training_source_overlap_rejected(self):
        cases, outputs = fixtures()
        with self.assertRaisesRegex(ValueError, "training and evaluation source identity overlap"):
            evaluate_finance_benchmark(cases, outputs, train_source_hashes=["a"*64])

    def test_declared_unseen_source_has_explicit_status(self):
        cases, outputs = fixtures()
        report = evaluate_finance_benchmark(cases, outputs, train_source_hashes=["b"*64])
        self.assertEqual(report["training_source_overlap_gate"], "CHECKED")
        self.assertEqual(report["train_source_hashes_declared"], 1)
        self.assertFalse(report["blinded_holdout_independently_verified"])

    def test_unset_source_history_is_never_called_checked(self):
        cases, outputs = fixtures()
        report = evaluate_finance_benchmark(cases, outputs)
        self.assertEqual(report["training_source_overlap_gate"], "NOT_DECLARED")

    def test_no_execute_trading_authority(self):
        cases, outputs = fixtures()
        outputs[0]["action"] = "SEND_ORDER"
        with self.assertRaisesRegex(ValueError,"execution-capable"):
            evaluate_finance_benchmark(cases, outputs)

    def test_unknown_or_duplicate_outputs_rejected(self):
        cases, outputs = fixtures()
        with self.assertRaisesRegex(ValueError,"duplicate"):
            evaluate_finance_benchmark(cases, outputs+copy.deepcopy(outputs))
        outputs[0]["case_id"] = "UNKNOWN"
        with self.assertRaisesRegex(ValueError,"unknown"):
            evaluate_finance_benchmark(cases, outputs)

    def test_duplicate_gold_or_case_ids_rejected(self):
        cases, outputs = fixtures()
        with self.assertRaisesRegex(ValueError,"duplicate benchmark case"):
            evaluate_finance_benchmark(cases+copy.deepcopy(cases), outputs)
        cases[0]["gold_facts"] *= 2
        with self.assertRaisesRegex(ValueError,"unique approved"):
            evaluate_finance_benchmark(cases, outputs)

    def test_unsupported_fact_is_not_explanation(self):
        cases, outputs = fixtures()
        outputs[0]["claims"].append({"fact_id":"HALLUCINATED_RATE","source_hash":"a"*64})
        row = evaluate_finance_benchmark(cases, outputs)["models"][0]["metrics"]
        self.assertEqual(row["unsupported_claims"], 1)
        self.assertEqual(row["grounded_claim_precision"], 0.5)


if __name__ == "__main__":
    unittest.main()
