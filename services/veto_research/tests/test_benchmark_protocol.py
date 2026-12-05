import unittest
from copy import deepcopy
from veto_research.benchmark_protocol import build_protocol, score_protocol
from veto_research.finance_benchmark import digest
from test_finance_benchmark import fixtures

PARTICIPANTS = [
    {"model_id": "VETO_V1", "revision": "native-fixture", "settings_sha256": "a"*64},
    {"model_id": "OTHER_FIXTURE", "revision": "external-fixture", "settings_sha256": "b"*64},
]
OPTIONS = {"evaluator_revision": "c"*40, "conditions": b"same frozen inputs, no network", "train_source_hashes": ["d"*64]}


class BenchmarkProtocolTests(unittest.TestCase):
    def setUp(self):
        self.cases, self.outputs = fixtures()
        self.protocol = build_protocol(self.cases, PARTICIPANTS, **OPTIONS)
        self.sha = digest(self.protocol)

    def score(self, **changes):
        args = dict(protocol=self.protocol, expected_protocol_hash=self.sha, cases=self.cases,
                    outputs=self.outputs, **OPTIONS)
        args.update(changes)
        return score_protocol(**args)

    def test_scoring_preserves_missing_participants_and_no_quality_claim(self):
        report = self.score()
        self.assertEqual(report["protocol_hash"], self.sha)
        models = {row["model_id"]: row for row in report["models"]}
        self.assertEqual(models["OTHER_FIXTURE"]["metrics"]["response_coverage"], 0)
        self.assertEqual(models["VETO_V1"]["metrics"]["gold_fact_recall"], 1)
        self.assertFalse(report["independent_precommitment_verified"])
        self.assertFalse(report["participant_execution_verified"])
        self.assertEqual(report["quality_claim"], "NOT_ESTABLISHED")

    def test_suite_or_conditions_or_evaluator_drift_is_rejected(self):
        changed = deepcopy(self.cases)
        changed[0]["expected_action"] = "WAIT"
        for change in ({"cases": changed}, {"conditions": b"different rules"},
                       {"evaluator_revision": "e"*40}, {"train_source_hashes": []}):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, "inputs mismatch"):
                self.score(**change)

    def test_modified_participant_cannot_match_original_commitment(self):
        changed = deepcopy(self.protocol)
        changed["participants"][0]["revision"] = "new-model"
        with self.assertRaisesRegex(ValueError, "commitment mismatch"):
            self.score(protocol=changed)
        with self.assertRaises(ValueError):
            self.score(expected_protocol_hash="bad")

    def test_undeclared_outputs_rejected(self):
        with self.assertRaisesRegex(ValueError, "undeclared"):
            self.score(outputs=[{**self.outputs[0], "model_id": "NOT_DECLARED"}])

    def test_protocol_normalization_and_invalid_declarations(self):
        self.assertEqual(build_protocol(self.cases, PARTICIPANTS[::-1], **OPTIONS), self.protocol)
        for participants in ([], PARTICIPANTS*2, [{**PARTICIPANTS[0], "settings_sha256": "bad"}]):
            with self.assertRaises(ValueError):
                build_protocol(self.cases, participants, **OPTIONS)
        with self.assertRaisesRegex(ValueError, "source identity overlap"):
            build_protocol(self.cases, PARTICIPANTS, **{**OPTIONS, "train_source_hashes": ["a"*64]})

    def test_non_json_keys_cannot_alias_committed_data(self):
        changed = deepcopy(self.cases)
        changed[0][1] = "alias"
        with self.assertRaisesRegex(ValueError, "non-string"):
            build_protocol(changed, PARTICIPANTS, **OPTIONS)
        bad = deepcopy(self.outputs)
        bad[0][1] = "alias"
        with self.assertRaisesRegex(ValueError, "non-string"):
            self.score(outputs=bad)
