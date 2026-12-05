import unittest
from veto_research.benchmark_roster import evaluation_roster


class RosterTests(unittest.TestCase):
    def test_absent_model_remains_in_declared_roster(self):
        self.assertEqual(evaluation_roster(["VETO", "Claude", "GPT"], ["VETO"]), ["Claude", "GPT", "VETO"])

    def test_all_models_absent(self):
        self.assertEqual(evaluation_roster(["VETO", "GPT"], []), ["GPT", "VETO"])
        with self.assertRaises(ValueError):
            evaluation_roster(None, [])

    def test_legacy_inferred_roster(self):
        self.assertEqual(evaluation_roster(None, ["VETO", "GPT", "VETO"]), ["GPT", "VETO"])

    def test_undeclared_response_rejected(self):
        with self.assertRaisesRegex(ValueError, "undeclared"):
            evaluation_roster(["VETO"], ["GPT"])

    def test_invalid_roster(self):
        for roster in ([], ["VETO", "VETO"], [True], [""], ["a b"], "VETO", [str(i) for i in range(33)]):
            with self.subTest(roster=roster), self.assertRaises(ValueError):
                evaluation_roster(roster, [])
