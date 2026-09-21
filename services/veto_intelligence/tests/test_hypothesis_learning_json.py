import unittest

from veto_intelligence.hypothesis_learning_runner import _json_rows


class HypothesisLearningJsonTests(unittest.TestCase):
    def test_jsonb_string_array_is_decoded(self):
        rows = _json_rows('[{"hypothesis_id":"h1","status":"SUPPORTED"}]')
        self.assertEqual(rows[0]["hypothesis_id"], "h1")

    def test_postgres_array_json_strings_are_decoded(self):
        rows = _json_rows(['{"hypothesis_id":"h1"}', '{"hypothesis_id":"h2"}'])
        self.assertEqual([row["hypothesis_id"] for row in rows], ["h1", "h2"])

    def test_invalid_json_is_ignored(self):
        self.assertEqual(_json_rows("not-json"), ())


if __name__ == "__main__":
    unittest.main()
