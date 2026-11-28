"""VETO AI development: reproducible independent research-only governance checks."""
import sys
import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from veto_research.model_development import assess_candidate, model_lab_snapshot


def candidate(**changes):
    metrics = {"train_count": 100, "holdout_count": 60, "brier": .17,
               "baseline_brier": .22, "train_stop_ms": 1000,
               "holdout_start_ms": 2000, "holdout_stop_ms": 3000}
    row = {"id": "1"*64, "artifact": "2"*64,
           "trained_until_ms": 1000, "evaluation": metrics,
           "created_at": datetime(2026,11,23,tzinfo=UTC),
           "review_state": None, "review_evidence_hash": None,
           "evidence": {
               "version": 1, "passport_hash": "3"*64, "artifact_hash": "2"*64,
               "dataset_id": "4"*64, "source_commit": "5"*40,
               "summary": {"model_state": "CANDIDATE", "evaluation": metrics},
               "scope": {"venue": "BINANCE", "market": "spot",
                         "symbol": "BTCUSDT", "interval": "4h"},
           }}
    row.update(changes)
    if "evaluation" in changes:
        row["evidence"] = {**row["evidence"], "summary": {
            "model_state": "CANDIDATE", "evaluation": changes["evaluation"]}}
    # Build the same canonical passport identity as worker.execute.
    try:
        raw=json.dumps({k:v for k,v in row["evidence"].items() if k!="passport_hash"},
                       sort_keys=True,ensure_ascii=False,separators=(",",":"),allow_nan=False).encode()
        row["evidence"]["passport_hash"]=hashlib.sha256(raw).hexdigest()
        row["id"]=row["evidence"]["passport_hash"]
    except ValueError:
        pass  # non-finite fixture must fail provenance and metrics
    return row


def candidate_with_metrics(**changes):
    """Update both the registry and the matching immutable-passport fixture."""
    row = candidate()
    return candidate(evaluation={**row["evaluation"], **changes})


class ModelDevelopment(unittest.TestCase):
    def test_valid_offline_but_not_approved(self):
        result = assess_candidate(candidate())
        self.assertEqual(result["status"], "OFFLINE_CANDIDATE")
        self.assertAlmostEqual(result["metrics"]["holdout_improvement"], .05)
        self.assertIn("INDEPENDENT_SHADOW_REVIEW_REQUIRED", result["reason_codes"])
        self.assertFalse(result["approved_for_live_trading"])
        self.assertEqual(result["next_research_step"], "REQUEST_INDEPENDENT_SHADOW_REVIEW")
        self.assertFalse(result["automatically_queued"])

    def test_shadow_and_champion_are_governed_research_only(self):
        for review, expected in (("shadow_approved", "SHADOW_REVIEWED"),
                                 ("research_champion_approved", "RESEARCH_CHAMPION_REVIEWED")):
            result = assess_candidate(candidate(review_state=review,
                                                review_evidence_hash="6"*64))
            self.assertEqual(result["status"], expected)
            self.assertFalse(result["grants_execution_authority"])

    def test_revocation_and_rejection_precede_offline_metrics(self):
        for review, state in (("revoked", "REVOKED"), ("shadow_rejected", "REJECTED")):
            self.assertEqual(assess_candidate(candidate(review_state=review,
                    review_evidence_hash="6"*64))["status"], state)

    def test_tampered_lineage_fails_closed(self):
        row = candidate()
        row["evidence"]["artifact_hash"] = "9"*64
        self.assertEqual(assess_candidate(row)["status"], "HOLD")
        self.assertIn("PROVENANCE_INCOMPLETE", assess_candidate(row)["reason_codes"])

    def test_passport_hash_and_candidate_identity_are_bound(self):
        row=candidate()
        row["id"]="9"*64
        self.assertIn("PROVENANCE_INCOMPLETE",assess_candidate(row)["reason_codes"])
        row=candidate()
        row["evidence"]["scope"]["symbol"]="ETHUSDT"
        self.assertEqual(assess_candidate(row)["status"],"HOLD")

    def test_review_without_proof_fails_closed(self):
        result = assess_candidate(candidate(review_state="shadow_approved"))
        self.assertEqual(result["status"], "HOLD")
        self.assertIn("REVIEW_PROOF_MISSING", result["reason_codes"])

    def test_future_leakage_or_training_cutoff_mismatch(self):
        row = candidate_with_metrics(holdout_start_ms=999)
        result = assess_candidate(row)
        self.assertEqual(result["status"], "HOLD")
        self.assertIn("POINT_IN_TIME_SPLIT_INVALID", result["reason_codes"])

    def test_weak_baseline_not_promoted(self):
        row = candidate_with_metrics(brier=.25)
        result = assess_candidate(row)
        self.assertEqual(result["status"], "HOLD")
        self.assertIn("NO_OFFLINE_BASELINE_IMPROVEMENT", result["reason_codes"])

    def test_low_sample_not_promoted(self):
        row = candidate_with_metrics(holdout_count=15)
        result=assess_candidate(row)
        self.assertEqual(result["status"], "HOLD")
        self.assertEqual(result["next_research_step"], "COLLECT_FRESH_INDEPENDENT_LABELS")

    def test_mutated_evaluation_with_stale_passport_is_quarantined(self):
        row = candidate()
        row["evaluation"] = {**row["evaluation"], "holdout_count": 15}
        result = assess_candidate(row)
        self.assertEqual(result["status"], "HOLD")
        self.assertIn("PROVENANCE_INCOMPLETE", result["reason_codes"])
        self.assertEqual(result["next_research_step"], "QUARANTINE_AND_REVERIFY")

    def test_nonfinite_bool_and_invalid_scores_rejected(self):
        for score in (float("nan"), float("inf"), True, -1.0, 1.01, 10**400):
            row = candidate_with_metrics(brier=score)
            self.assertIn("LOSS_METRICS_INVALID", assess_candidate(row)["reason_codes"])

    def test_unknown_review_state_cannot_approve(self):
        result = assess_candidate(candidate(review_state="production_approved",
                                           review_evidence_hash="6"*64))
        self.assertEqual(result["status"], "HOLD")
        self.assertIn("REVIEW_STATE_INVALID", result["reason_codes"])

    def test_snapshot_is_read_only_and_never_fakes_candidates(self):
        class FakeConn:
            def execute(self, sql, params):
                self.sql, self.params = sql, params
                return self
            def fetchall(self):
                return []
        con = FakeConn()
        view = model_lab_snapshot(con)
        self.assertEqual(view["status"], "NO_REGISTERED_MODELS")
        self.assertEqual(view["quality_claim"], "NOT_ESTABLISHED")
        self.assertEqual(view["models"], [])
        self.assertEqual(con.params, (30,))
        self.assertIn("genesis.models", con.sql)
        self.assertNotIn("insert", con.sql.lower())
        self.assertFalse(view["grants_execution_authority"])

    def test_operator_view_limits_and_counts(self):
        class FakeConn:
            def execute(self, sql, params):
                return self
            def fetchall(self):
                return [candidate(), candidate(review_state="revoked", review_evidence_hash="6"*64)]
        view = model_lab_snapshot(FakeConn())
        self.assertEqual(view["candidate_count"], 2)
        self.assertEqual(view["counts"]["REVOKED"], 1)
        self.assertEqual(view["counts"]["OFFLINE_CANDIDATE"], 1)


if __name__ == "__main__":
    unittest.main()
