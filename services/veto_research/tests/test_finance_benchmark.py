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

    def test_missing_responses_count_against_full_suite(self):
        cases,outputs=fixtures()
        other=copy.deepcopy(cases[0])
        other.update(case_id="RISK_2",domain="RISK",expected_action="WAIT")
        report=evaluate_finance_benchmark(cases+[other],outputs)
        m=report["models"][0]["metrics"]
        self.assertEqual(m["cases"],2)
        self.assertEqual(m["responded_cases"],1)
        self.assertEqual(m["missing_responses"],1)
        self.assertEqual(m["response_coverage"],.5)
        self.assertEqual(m["gold_fact_recall"],.5)
        self.assertEqual(m["research_action_accuracy"],0)
        self.assertEqual(report["models"][0]["domains"]["RISK"]["gold_fact_recall"],0)

    def test_declared_model_without_responses_remains_in_denominator(self):
        cases, outputs = fixtures()
        cases[0]["expected_action"] = "WAIT"
        report = evaluate_finance_benchmark(cases, outputs, expected_model_ids=["VETO_V1", "GPT_FIXTURE"])
        models = {m["model_id"]: m for m in report["models"]}
        self.assertEqual(report["declared_model_ids"], ["GPT_FIXTURE", "VETO_V1"])
        missing = models["GPT_FIXTURE"]["metrics"]
        self.assertEqual(missing["cases"], 1)
        self.assertEqual(missing["responded_cases"], 0)
        self.assertEqual(missing["missing_responses"], 1)
        self.assertEqual(missing["gold_fact_recall"], 0)
        self.assertEqual(missing["research_action_accuracy"], 0)
        self.assertEqual(models["GPT_FIXTURE"]["coverage"], "EXPLORATORY")
        self.assertFalse(models["GPT_FIXTURE"]["production_approval"])

    def test_all_declared_models_missing_and_undeclared_response(self):
        cases, outputs = fixtures()
        report = evaluate_finance_benchmark(cases, [], expected_model_ids=["VETO_V1", "GPT_FIXTURE"])
        self.assertEqual(len(report["models"]), 2)
        self.assertTrue(all(m["metrics"]["response_coverage"] == 0 for m in report["models"]))
        with self.assertRaisesRegex(ValueError, "undeclared"):
            evaluate_finance_benchmark(cases, outputs, expected_model_ids=["GPT_FIXTURE"])
        with self.assertRaises(ValueError):
            evaluate_finance_benchmark(cases, [])

    def test_numeric_gold_requires_value_and_unit(self):
        cases,outputs=fixtures()
        cases[0]["gold_facts"][0]["numeric"]={"value":"5.00","abs_tolerance":"0.01","unit":"PCT"}
        for value in (None,{"value":"5.02","unit":"PCT"},{"value":"5.00","unit":"BPS"},
                      {"value":5.0,"unit":"PCT"},{"value":"NaN","unit":"PCT"}):
            outputs[0]["claims"][0]["numeric"]=value
            m=evaluate_finance_benchmark(cases,outputs)["models"][0]["metrics"]
            self.assertEqual(m["numeric_fact_recall"],0)
            self.assertEqual(m["gold_fact_recall"],0)
        outputs[0]["claims"][0]["numeric"]={"value":"5.01","unit":"PCT"}
        self.assertEqual(evaluate_finance_benchmark(cases,outputs)["models"][0]["metrics"]["numeric_fact_recall"],1)

    def test_action_label_does_not_invent_accuracy_for_unlabelled(self):
        cases,outputs=fixtures()
        self.assertIsNone(evaluate_finance_benchmark(cases,outputs)["models"][0]["metrics"]["research_action_accuracy"])
        cases[0]["expected_action"]="WAIT"
        self.assertEqual(evaluate_finance_benchmark(cases,outputs)["models"][0]["metrics"]["research_action_accuracy"],0)
        outputs[0]["action"]="WAIT"
        self.assertEqual(evaluate_finance_benchmark(cases,outputs)["models"][0]["metrics"]["research_action_accuracy"],1)

    def test_malformed_envelopes_rejected_cleanly(self):
        for key,value in (("domain",[]),("expected_action",{})):
            cases,outputs=fixtures()
            cases[0][key]=value
            with self.assertRaises(ValueError):
                evaluate_finance_benchmark(cases,outputs)
        cases,outputs=fixtures()
        outputs[0]["case_id"]=[]
        with self.assertRaises(ValueError):
            evaluate_finance_benchmark(cases,outputs)
        cases,outputs=fixtures()
        with self.assertRaises(ValueError):
            evaluate_finance_benchmark(cases,outputs,train_dataset_hashes={})

    def test_bounded_model_comparison(self):
        cases,outputs=fixtures()
        many=[{**outputs[0],"model_id":f"MODEL_{i}"} for i in range(33)]
        with self.assertRaisesRegex(ValueError,"too many benchmark models"):
            evaluate_finance_benchmark(cases,many)
        self.assertEqual(len(evaluate_finance_benchmark(cases,many[:32])["models"]),32)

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
