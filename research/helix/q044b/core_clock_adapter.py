"""Q044B: adapter to CORE #1019. No source custody or trading authority.

Run with the pinned CORE checkout on PYTHONPATH, not the older HELIX baseline.
The trusted caller must bind evidence IDs to exact archived records.
"""
from datetime import datetime, timedelta, timezone
import re

CORE_COMMIT = "a640a6d10fc9099665e8e04a6d3caec1814ecbe0"
KEYS = ("instrumentId", "venue", "marketType", "quoteCurrency", "contractSpecId")
EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)

def _text(value):
    return isinstance(value, str) and bool(value.strip()) and len(value) <= 256

def _clock(value):
    if type(value) is not int or not 10**12 <= value <= 4102444800000:
        raise ValueError("INVALID_CLOCK")
    return EPOCH + timedelta(milliseconds=value)

def _hash(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None

def check_core_clocks(context, rows, cutoff):
    fail = lambda reason: {"status": "WAIT", "reason": reason, "authenticated": False, "tradeAuthorized": False}
    try:
        from veto_intelligence.historical import ReplayEvidence, ReplayDecisionInput
    except ImportError:
        return fail("PINNED_CORE_UNAVAILABLE")
    try:
        at = _clock(cutoff)
        if not isinstance(context, dict) or not all(_text(context.get(k)) for k in (*KEYS, "actorKey", "sessionEpoch", "strategyVersion")):
            return fail("INVALID_CONTEXT")
        if not isinstance(rows, list) or not 1 <= len(rows) <= 128:
            return fail("INVALID_RECORDS")
        evidence, records, ids, revisions = [], [], set(), set()
        for row in rows:
            if not isinstance(row, dict) or row.get("scope") != {k: context[k] for k in KEYS}:
                return fail("SCOPE_MISMATCH")
            eid, digest = row.get("evidenceId"), row.get("contentSha256")
            key = tuple(row.get(k) for k in ("sourceId", "recordId", "revision"))
            if not _hash(eid) or not _hash(digest) or eid in ids or not all(_text(k) for k in key) or key in revisions:
                return fail("RECORD_ID_MISMATCH")
            ids.add(eid)
            revisions.add(key)
            published = row.get("publishedAt")
            if published is None:
                return fail("SOURCE_PUBLICATION_UNVERIFIED")
            ev = ReplayEvidence(source_id=key[0], record_id=key[1], revision=key[2],
                content_sha256=digest, observed_at=_clock(row.get("observedAt")),
                published_at=_clock(published), acquired_at=_clock(row.get("acquiredAt")),
                admitted_at=_clock(row.get("admittedAt")))
            evidence.append(ev)
            records.append({k: row[k] for k in ("evidenceId", "contentSha256", "observedAt", "publishedAt", "acquiredAt", "admittedAt")})
        ReplayDecisionInput(decision_at=at, feature_cutoff=at,
            observation_max_timestamp=max(e.observed_at for e in evidence),
            model_version="helix-crisis-fusion-q044b", feature_versions=("sentinel-reference",),
            evidence=tuple(evidence)).assert_no_lookahead(require_verified_availability=True)
        return {"schema": "helix-core-clock-check-v1", "status": "CORE_CLOCKS_CHECKED",
            "mode": "VERIFIED_PUBLICATION_CLOCKS", "coreCommit": CORE_COMMIT,
            "cutoff": cutoff, "scope": {k: context[k] for k in KEYS},
            **{k: context[k] for k in ("actorKey", "sessionEpoch", "strategyVersion")},
            "records": records, "authenticated": False, "tradeAuthorized": False}
    except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
        return fail("CORE_AVAILABILITY_REJECTED")
