"""Paired benchmark tests use synthetic labels only, never market evidence."""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.finance_paired_comparison import compare_financial_models


DOMAINS = ("MACRO", "RATES", "FX", "EQUITIES", "COMMODITIES")


def cases_and_outputs(n=100):
    cases, outputs = [], []
    for i in range(n):
        key = f"CASE_{i:04d}"
        source = f"{i+1:064x}"
        fact = f"OBS_{i:04d}"
        cases.append({
            "case_id": key, "domain": DOMAINS[i % len(DOMAINS)],
            "as_of_ms": 1700000200000 + i * 100000,
            "sources": [{"source_hash": source, "available_at_ms": 1700000100000 + i * 100000}],
            "gold_facts": [{"fact_id": fact, "source_hash": source}],
        })
        outputs.append({
            "model_id": "VETO_TEST", "case_id": key, "action": "RESEARCH",
            "claims": [{"fact_id": fact, "source_hash": source}],
        })
        outputs.append({
            "model_id": "BASE_TEST", "case_id": key, "action": "WAIT",
            "claims": [{"fact_id": fact, "source_hash": source}] if i % 2 == 0 else [],
        })
    return cases, outputs


def paired(cases=None, outputs=None):
    if cases is None or outputs is None:
        cases, outputs = cases_and_outputs()
    return compare_financial_models(cases, outputs, challenger="VETO_TEST", baseline="BASE_TEST")


class FinancePairedComparison(unittest.TestCase):
    def test_exactly_paired_research_signal_without_authority(self):
        result = paired()
        self.assertEqual(result["state"], "RESEARCH_COMPARISON_READY")
        self.assertEqual(result["matched_case_count"], 100)
        self.assertEqual(result["mean_challenger_score"], 1)
        self.assertEqual(result["mean_baseline_score"], .5)
        self.assertGreater(result["case_bootstrap_ci_95"][0], 0)
        self.assertEqual(result["review_signal"], "REVIEW_ONLY")
        self.assertEqual(result["quality_claim"], "NOT_ESTABLISHED")
        self.assertFalse(result["grants_model_promotion_authority"])
        self.assertFalse(result["grants_execution_authority"])

    def test_correct_source_with_wrong_numeric_value_cannot_win(self):
        cases, outputs = cases_and_outputs()
        for i, case in enumerate(cases):
            case["gold_facts"][0]["numeric"] = {"value":"2.50","abs_tolerance":"0.01","unit":"PCT"}
            outputs[2*i]["claims"][0]["numeric"] = {"value":"99","unit":"PCT"}
            outputs[2*i+1]["claims"] = [{**case["gold_facts"][0],
                                          "numeric":{"value":"2.51","unit":"PCT"}}]
        report = paired(cases, outputs)
        self.assertEqual(report["scoring_revision"], "numeric-label-aware-v2")
        self.assertEqual(report["mean_challenger_score"], 0)
        self.assertEqual(report["mean_baseline_score"], 1)
        self.assertEqual(report["mean_paired_delta"], -1)
        self.assertEqual(report["review_signal"], "NO_CONVINCING_RESEARCH_EDGE")

    def test_missing_wrong_unit_and_non_string_source_fail_grounding(self):
        cases, outputs = cases_and_outputs(5)
        for i, case in enumerate(cases):
            case["gold_facts"][0]["numeric"] = {"value":"10","abs_tolerance":"0","unit":"USD"}
            correct = {"fact_id":case["gold_facts"][0]["fact_id"],
                       "source_hash":case["sources"][0]["source_hash"],
                       "numeric":{"value":"10","unit":"USD"}}
            outputs[2*i+1]["claims"] = [correct]
            outputs[2*i]["claims"] = [
                {**correct,"numeric":{"value":"10","unit":"EUR"}},
                {k:v for k,v in correct.items() if k!="numeric"},
                {**correct,"source_hash":[]}]
        report = paired(cases, outputs)
        self.assertEqual(report["mean_challenger_score"], 0)
        self.assertEqual(report["mean_baseline_score"], 1)

    def test_duplicate_correct_claim_does_not_raise_paired_f1(self):
        cases, outputs = cases_and_outputs(1)
        outputs[0]["claims"].append(copy.deepcopy(outputs[0]["claims"][0]))
        result = paired(cases, outputs)
        self.assertAlmostEqual(result["mean_challenger_score"], 2/3, places=6)
        self.assertEqual(result["mean_baseline_score"], 1)

    def test_one_missing_baseline_case_blocks_entire_comparison(self):
        cases, outputs = cases_and_outputs()
        outputs = [x for x in outputs if not (x["model_id"] == "BASE_TEST" and x["case_id"] == "CASE_0004")]
        report = paired(cases, outputs)
        self.assertEqual(report["state"], "INCOMPLETE_MATCHED_COMPARISON")
        self.assertEqual(report["missing_by_model"]["BASE_TEST"]["count"], 1)
        self.assertNotIn("mean_paired_delta", report)

    def test_training_source_overlap_blocks_paired_comparison(self):
        cases, outputs = cases_and_outputs()
        with self.assertRaisesRegex(ValueError, "training and evaluation source identity overlap"):
            compare_financial_models(cases, outputs, challenger="VETO_TEST",
                                     baseline="BASE_TEST",
                                     train_source_hashes=[cases[0]["sources"][0]["source_hash"]])

    def test_unknown_training_history_is_disclosed(self):
        report = paired()
        self.assertEqual(report["training_source_overlap_gate"], "NOT_DECLARED")
        self.assertEqual(report["quality_claim"], "NOT_ESTABLISHED")

    def test_pairing_rejects_different_names(self):
        cases, outputs = cases_and_outputs()
        with self.assertRaisesRegex(ValueError, "two distinct"):
            compare_financial_models(cases, outputs, challenger="SAME", baseline="SAME")

    def test_temporal_future_source_blocks_comparison(self):
        cases, outputs = cases_and_outputs()
        cases[2]["sources"][0]["available_at_ms"] = cases[2]["as_of_ms"] + 1
        with self.assertRaisesRegex(ValueError, "future source leakage"):
            paired(cases, outputs)

    def test_duplicate_or_order_call_blocks_comparison(self):
        cases, outputs = cases_and_outputs()
        with self.assertRaisesRegex(ValueError, "duplicate"):
            paired(cases, outputs + [copy.deepcopy(outputs[0])])
        outputs[0]["action"] = "SEND_ORDER"
        with self.assertRaisesRegex(ValueError, "execution-capable"):
            paired(cases, outputs)

    def test_small_fixture_must_not_claim_readiness(self):
        cases, outputs = cases_and_outputs(15)
        result = paired(cases, outputs)
        self.assertEqual(result["state"], "INSUFFICIENT_BREADTH")
        self.assertEqual(result["review_signal"], "NO_CONVINCING_RESEARCH_EDGE")

    def test_determinism_under_reordered_output(self):
        cases, outputs = cases_and_outputs()
        a = paired(cases, outputs)
        b = paired(cases, list(reversed(outputs)))
        self.assertEqual(a["case_bootstrap_ci_95"], b["case_bootstrap_ci_95"])
        self.assertEqual(a["mean_paired_delta"], b["mean_paired_delta"])


if __name__ == "__main__":
    unittest.main()
