"""Shared immutable capture readback for manual and worker acceptance."""
import json
from . import market_brief as mb
from .market import canonical, digest


def verify_current_capture(store, brief, rebuilt, prior=None):
    """Read back the exact stored brief and recompute both lifecycle projections."""
    from .financial_memory import advance
    artifact_id = brief["artifact_id"]
    artifact = store.get(artifact_id, max_bytes=256 * 1024)
    if digest(artifact) != artifact_id or artifact != canonical({k:v for k,v in brief.items() if k != "artifact_id"}):
        raise ValueError("current artifact content mismatch")
    previous, available = None, None
    if prior:
        # The caller has already replayed the prior receipt before I/O.
        raw = store.get(prior["artifact_id"], max_bytes=256 * 1024)
        if digest(raw) != prior["artifact_id"]:
            raise ValueError("prior artifact checksum mismatch")
        previous = json.loads(raw)
        if previous["evidence"]["id"] != prior["evidence_id"]:
            raise ValueError("prior artifact identity mismatch")
        available = prior["completed_ms"]
    expected = advance(rebuilt, previous, previous_available_ms=available)
    evolution = mb.compare(rebuilt, previous, previous_available_ms=available)
    if brief["financial_memory"] != expected or brief["evolution"] != evolution:
        raise ValueError("current capture memory or evolution mismatch")
    return expected
