import unittest
import json
from unittest.mock import Mock, patch
from veto_research.planner_response import decode_planner_response, read_planner_response, MAX_PLANNER_BYTES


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

    def test_streamed_response_and_size_limit(self):
        raw = json.dumps(response()).encode()
        stream = Mock()
        stream.headers = {"content-type": "application/json"}
        stream.iter_bytes.return_value = [raw[:5], raw[5:]]
        self.assertEqual(read_planner_response(stream), ["market"])
        stream.iter_bytes.assert_called_once_with(chunk_size=4096)
        stream.iter_bytes.return_value = [b"x"*MAX_PLANNER_BYTES, b"x"]
        with self.assertRaisesRegex(ValueError, "oversized"):
            read_planner_response(stream)

    def test_reject_headers_before_reading(self):
        for headers in ({"content-type":"text/html"},
                        {"content-type":"application/json", "content-length":str(MAX_PLANNER_BYTES+1)},
                        {"content-type":"application/json", "content-length":"-1"}):
            stream = Mock()
            stream.headers = headers
            with self.assertRaises(ValueError):
                read_planner_response(stream)
            stream.iter_bytes.assert_not_called()

    def test_outer_json_duplicate_keys_and_invalid_utf8(self):
        for raw in (b'{"output":[],"output":[]}', b'\xff'):
            stream = Mock()
            stream.headers = {"content-type":"application/json"}
            stream.iter_bytes.return_value = [raw]
            with self.assertRaises(ValueError):
                read_planner_response(stream)

    def test_expired_before_read_never_consumes_body(self):
        stream = Mock()
        with patch("veto_research.planner_response.monotonic", return_value=12):
            with self.assertRaisesRegex(TimeoutError, "deadline"):
                read_planner_response(stream, deadline=12)
        stream.iter_bytes.assert_not_called()

    def test_late_chunk_and_late_eof_rejected(self):
        raw = json.dumps(response()).encode()
        for times in ([0, 12], [0, 1, 12]):
            stream = Mock()
            stream.headers = {"content-type": "application/json"}
            stream.iter_bytes.return_value = [raw]
            with patch("veto_research.planner_response.monotonic", side_effect=times):
                with self.assertRaisesRegex(TimeoutError, "deadline"):
                    read_planner_response(stream, deadline=12)

    def test_late_decode_is_not_returned_as_success(self):
        stream = Mock()
        stream.headers = {"content-type": "application/json"}
        stream.iter_bytes.return_value = [json.dumps(response()).encode()]
        for times, succeeds in (([0, 1, 2, 11.99], True), ([0, 1, 2, 12], False)):
            with patch("veto_research.planner_response.monotonic", side_effect=times):
                if succeeds:
                    self.assertEqual(read_planner_response(stream, deadline=12), ["market"])
                else:
                    with self.assertRaisesRegex(TimeoutError, "deadline"):
                        read_planner_response(stream, deadline=12)
