"""Bounded external planner response decoder; never an execution authority."""
import json
from time import monotonic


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

MAX_PLANNER_BYTES = 64 * 1024
PLANNER_DEADLINE_SECONDS = 12


def planner_deadline():
    return monotonic() + PLANNER_DEADLINE_SECONDS


def check_planner_deadline(deadline):
    if monotonic() >= deadline:
        raise TimeoutError("planner deadline exceeded")


def read_planner_response(response, *, deadline=None):
    """Bound response bytes and reject expired results at each observable boundary."""
    if deadline is None:
        deadline = planner_deadline()
    check_planner_deadline(deadline)
    response.raise_for_status()
    if response.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
        raise ValueError("invalid planner content type")
    declared = response.headers.get("content-length")
    if declared is not None and (not declared.isascii() or not declared.isdecimal()
                                 or len(declared) > 10 or int(declared) > MAX_PLANNER_BYTES):
        raise ValueError("invalid or oversized planner content length")
    raw = bytearray()
    for chunk in response.iter_bytes(chunk_size=4096):
        check_planner_deadline(deadline)
        if len(raw) + len(chunk) > MAX_PLANNER_BYTES:
            raise ValueError("oversized planner response")
        raw.extend(chunk)
    check_planner_deadline(deadline)
    sections = decode_planner_response(json.loads(raw.decode("utf-8"), object_pairs_hook=_unique_object))
    check_planner_deadline(deadline)
    return sections
