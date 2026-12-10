"""Bounded external planner response decoder; never an execution authority."""
import json


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate planner JSON key")
        result[key] = value
    return result


def decode_planner_response(body):
    if not isinstance(body, dict) or body.get("status", "completed") != "completed":
        raise ValueError("invalid or incomplete planner response")
    output = body.get("output")
    if not isinstance(output, list) or not 1 <= len(output) <= 16:
        raise ValueError("invalid planner output")
    texts = []
    for item in output:
        if not isinstance(item, dict):
            raise ValueError("invalid planner output item")
        if item.get("type") == "reasoning":
            continue
        if item.get("type") != "message" or item.get("status", "completed") != "completed":
            raise ValueError("unsupported or incomplete planner output item")
        content = item.get("content")
        if not isinstance(content, list) or not 1 <= len(content) <= 16:
            raise ValueError("invalid planner message")
        for part in content:
            if (not isinstance(part, dict) or part.get("type") != "output_text"
                    or not isinstance(part.get("text"), str) or len(part["text"]) > 1024):
                raise ValueError("invalid planner message content")
            texts.append(part["text"])
    if len(texts) != 1:
        raise ValueError("invalid planner text count")
    payload = json.loads(texts[0], object_pairs_hook=_unique_object)
    if not isinstance(payload, dict) or set(payload) != {"sections"}:
        raise ValueError("invalid planner envelope")
    return payload["sections"]
