import unittest
from veto_research.planner_response import decode_planner_response


def response(text='{"sections":["market"]}'):
    return {"status": "completed", "output": [{"type": "message", "status": "completed",
            "content": [{"type": "output_text", "text": text}]}]}


class PlannerResponseTests(unittest.TestCase):
    def test_completed_message_and_reasoning_metadata(self):
        body = response()
        body["output"].insert(0, {"type": "reasoning"})
        self.assertEqual(decode_planner_response(body), ["market"])

    def test_legacy_response_without_status(self):
        body = response()
        del body["status"]
        del body["output"][0]["status"]
        self.assertEqual(decode_planner_response(body), ["market"])

    def test_invalid_top_level_and_output(self):
        for body in (None, [], {}, {"status": "incomplete", "output": response()["output"]},
                     {"output": {}}, {"output": []}, {"output": [None]},
                     {"output": [{"type": "reasoning"}]*17}):
            with self.subTest(body=body), self.assertRaises(ValueError):
                decode_planner_response(body)

    def test_refusal_and_incomplete_message_cannot_hide_behind_text(self):
        for part in ({"type": "refusal", "refusal": "no"}, {"type": "output_text", "text": 1},
                     {"type": "output_text", "text": "x"*1025}, None):
            body = response()
            body["output"][0]["content"].append(part)
            with self.subTest(part=part), self.assertRaises(ValueError):
                decode_planner_response(body)
        body = response()
        body["output"][0]["status"] = "incomplete"
        with self.assertRaises(ValueError):
            decode_planner_response(body)

    def test_multiple_texts_and_unexpected_output_types(self):
        for item in (response()["output"][0], {"type": "function_call"}):
            body = response()
            body["output"].append(item)
            with self.assertRaises(ValueError):
                decode_planner_response(body)

    def test_duplicate_json_keys_and_invalid_envelope(self):
        for text in ('{"sections":["market"],"sections":["macro"]}', '{}', '[]',
                     '{"sections":[],"extra":1}', 'invalid'):
            with self.subTest(text=text), self.assertRaises(ValueError):
                decode_planner_response(response(text))
