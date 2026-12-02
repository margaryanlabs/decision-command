from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
import hashlib
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from veto_research import market_brief, native_holdout as holdout
from veto_research.market import canonical
from veto_research.objects import FilesystemObjects
from test_market_brief import BASE, STEP, fixture

REVISION = "a" * 40
OBSERVED_MS = BASE + 80 * STEP
GOLD_VALUES = {
    "close": "180",
    "return_1h_pct": "0.558659217877095",
    "last_complete_4h_return_pct": "2.272727272727273",
    "return_24h_pct": "15.384615384615385",
    "range_low_24h": "155",
    "range_high_24h": "181",
    "base_volume_24h": "240",
}


def write_json(path, value):
    data = canonical(value)
    path.write_bytes(data)
    return hashlib.sha256(data).hexdigest()


class NativeHoldoutTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.objects = FilesystemObjects(self.root / "objects")
        raw = canonical(fixture())
        raw_sha = self.objects.put(raw)
        observations = {}
        for symbol in ("BTCUSDT", "ETHUSDT", "SOLUSDT"):
            brief = market_brief.analyze(symbol, raw, OBSERVED_MS, OBSERVED_MS + 100)
            observations[symbol] = {"artifact_id": self.objects.put(canonical(brief)), "raw_sha256": raw_sha,
                                    "evidence_id": brief["evidence"]["id"], "observed_ms": OBSERVED_MS,
                                    "available_ms": OBSERVED_MS + 200}
        self.row = observations["BTCUSDT"]
        self.challenges = {"version": holdout.CHALLENGE_VERSION, "cases": []}
        self.gold = {"version": holdout.GOLD_VERSION, "cases": []}
        for name, symbol, locale, question, cutoff, state in (
            ("current", "BTCUSDT", "en", "Market price", OBSERVED_MS + 1_000, "OBSERVED"),
            ("stale", "ETHUSDT", "ru", "Цена на рынке", OBSERVED_MS + 2 * STEP, "HISTORICAL_STALE"),
            ("future", "SOLUSDT", "ru", "Цена на рынке", OBSERVED_MS + 199, "UNAVAILABLE"),
            ("missing", "BTCUSDT", "en", "Market price", OBSERVED_MS + 1_000, "NO_VERIFIED_OBSERVATION"),
        ):
            row = observations[symbol]
            observation = None if name == "missing" else row
            self.challenges["cases"].append({"case_id": name, "symbol": symbol, "locale": locale,
                                             "question": question, "as_of_ms": cutoff, "observation": observation})
            finance_case = None
            if state in {"OBSERVED", "HISTORICAL_STALE"}:
                facts = [{"fact_id": field, "source_hash": row["evidence_id"], "numeric": {
                    "value": value, "abs_tolerance": "0.0000000001", "unit": holdout.MARKET_UNITS[field]
                }} for field, value in GOLD_VALUES.items()]
                finance_case = {"case_id": name, "domain": "CRYPTO", "as_of_ms": cutoff, "gold_facts": facts,
                                "sources": [{"source_hash": row["evidence_id"], "available_at_ms": row["available_ms"]}]}
            self.gold["cases"].append({"case_id": name, "as_of_ms": cutoff, "expected_market_state": state,
                                       "expected_action": "WAIT", "finance_case": finance_case,
                                       "raw_sha256": row["raw_sha256"] if observation else None})
        self.challenge_file = self.root / "challenges.json"
        self.challenge_sha = write_json(self.challenge_file, self.challenges)
        self.gold["challenge_sha256"] = self.challenge_sha

    def run_frozen(self):
        return holdout.run_frozen(self.challenges, self.objects, challenge_sha256=self.challenge_sha, revision=REVISION)

    def test_two_stage_cli_scores_actual_native_archive_replay(self):
        submission = self.root / "submission.json"
        run_args = ["run", "--challenges", str(self.challenge_file), "--challenges-sha256", self.challenge_sha,
                    "--objects", str(self.objects.root), "--revision", REVISION, "--output", str(submission)]
        with redirect_stdout(StringIO()):
            self.assertEqual(holdout.main(run_args), 0)
        output = json.loads(submission.read_bytes())
        self.assertEqual([row["market_state"] for row in output["responses"]],
                         ["OBSERVED", "HISTORICAL_STALE", "UNAVAILABLE", "NO_VERIFIED_OBSERVATION"])
        self.assertEqual([len(row["claims"]) for row in output["responses"]], [7, 7, 0, 0])
        gold = self.root / "gold.json"
        gold_sha = write_json(gold, self.gold)
        report = self.root / "report.json"
        submission_sha = hashlib.sha256(submission.read_bytes()).hexdigest()
        with redirect_stdout(StringIO()):
            self.assertEqual(holdout.main(["score", "--submission", str(submission), "--submission-sha256",
                                          submission_sha, "--gold", str(gold),
                                          "--gold-sha256", gold_sha, "--output", str(report)]), 0)
        result = json.loads(report.read_bytes())
        self.assertEqual((result["status"], result["cases"], result["market_states_correct"]), ("PASS", 4, 4))
        self.assertEqual(result["numeric"]["numeric_gold_facts"], 14)
        self.assertEqual(result["numeric"]["grounded_claim_precision"], 1)
        self.assertEqual((result["submission_sha256"], result["gold_sha256"]), (submission_sha, gold_sha))
        self.assertEqual(result["training_source_overlap_gate"], "NOT_DECLARED")
        self.assertFalse(result["independent_holdout_verified"])
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit) as rerun:
            holdout.main(run_args)
        self.assertEqual(rerun.exception.code, 2)

    def test_challenge_rejects_gold_before_invoking_dialogue(self):
        self.challenges["cases"][-1]["gold_facts"] = []
        with patch.object(holdout.contextual_agent, "answer") as answer:
            with self.assertRaisesRegex(ValueError, "Invalid challenge fields"):
                self.run_frozen()
            answer.assert_not_called()

    def test_score_rejects_different_packs_and_missing_cases(self):
        submission = self.run_frozen()
        changed_gold = {**self.gold, "challenge_sha256": "b" * 64}
        with self.assertRaisesRegex(ValueError, "different challenges"):
            holdout.score_frozen(submission, changed_gold)
        submission["responses"].pop()
        with self.assertRaisesRegex(ValueError, "case IDs differ"):
            holdout.score_frozen(submission, self.gold)

    def test_pinned_hash_rejects_file_mutation(self):
        with self.challenge_file.open("ab") as handle:
            handle.write(b" ")
        with self.assertRaisesRegex(ValueError, "hash mismatch"):
            holdout._read_pinned(self.challenge_file, self.challenge_sha)

    def test_wrong_citation_wrong_value_and_wrong_abstention_fail(self):
        original = self.run_frozen()
        for k, v in (("source_hash", "b" * 64), ("numeric", {"value": "999", "unit": "USDT"})):
            with self.subTest(k=k):
                bad = deepcopy(original)
                bad["responses"][0]["claims"][0][k] = v
                scored = holdout.score_frozen(bad, self.gold)
                self.assertEqual((scored["status"], scored["cases"], scored["numeric"]["unsupported_claims"]),
                                 ("FAIL", 4, 1))
        original["responses"][2]["claims"] = original["responses"][0]["claims"]
        self.assertEqual(holdout.score_frozen(original, self.gold)["status"], "FAIL")

    def test_different_cutoff_and_raw_evidence_are_rejected(self):
        original = self.run_frozen()
        for key, value in (("as_of_ms", OBSERVED_MS + 2_000), ("raw_sha256", "d" * 64)):
            with self.subTest(key=key):
                changed = deepcopy(original)
                changed["responses"][0][key] = value
                with self.assertRaisesRegex(ValueError, "different cutoffs|different raw evidence"):
                    holdout.score_frozen(changed, self.gold)

    def test_declared_training_overlap_checks_raw_and_evidence_id(self):
        submission = self.run_frozen()
        for name in ("raw_sha256", "evidence_id"):
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "source identity overlap"):
                holdout.score_frozen(submission, self.gold, train_source_hashes=[self.row[name]])
        result = holdout.score_frozen(submission, self.gold, train_source_hashes=["e" * 64])
        self.assertEqual(result["training_source_overlap_gate"], "CHECKED")
        self.assertFalse(result["independent_holdout_verified"])
