"""Actor-scoped research archive; never stores account positions or credentials."""
import json
from datetime import datetime
from math import isfinite
from hashlib import sha256
from uuid import UUID
from urllib.parse import urlsplit, urlunsplit


def report_digest(report):
    encoded = json.dumps(report, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
    if len(encoded.encode("utf-8")) > 250000:
        raise ValueError("REPORT_TOO_LARGE")
    return sha256(encoded.encode("utf-8")).hexdigest(), encoded


def validate_report(report):
    if (not isinstance(report, dict) or report.get("authorizes_trade") is not False
            or report.get("decision") != "WAIT" or not isinstance(report.get("run_id"), str)):
        raise ValueError("INVALID_RESEARCH_REPORT")
    return UUID(report["run_id"])


def verify_report(row, run_id):
    report = row["report"]
    if validate_report(report) != UUID(str(run_id)):
        raise ValueError("ARCHIVE_RUN_MISMATCH")
    digest, _ = report_digest(report)
    if digest != row["report_hash"]:
        raise ValueError("ARCHIVE_HASH_MISMATCH")
    return report


def reserve(conn, actor, request_key, scope_hash, budget, quota):
    # Serialize reservations for this actor; never keep the lock during model calls.
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (str(actor),))
    existing = conn.execute("select scope_hash,status,report,run_id,report_hash from genesis.council_runs where actor=%s and request_key=%s",
                            (actor, request_key)).fetchone()
    if existing:
        if existing["scope_hash"] != scope_hash:
            raise ValueError("COUNCIL_REQUEST_CONFLICT")
        if existing["status"] == "finished":
            return "REPLAY", verify_report(existing, existing["run_id"])
        if existing["status"] != "pending":
            raise ValueError("INVALID_ARCHIVE_STATE")
        return "PENDING", None
    for _ in range(budget):
        if not quota(conn, actor, "copilot", 30):
            raise OverflowError("AI_QUOTA")
    conn.execute("insert into genesis.council_runs(actor,request_key,scope_hash) values (%s,%s,%s)",
                 (actor, request_key, scope_hash))
    return "RESERVED", None


def finish(conn, actor, request_key, report):
    validate_report(report)
    digest, encoded = report_digest(report)
    row = conn.execute("""update genesis.council_runs set status='finished',report=%s::jsonb,
        report_hash=%s,run_id=%s,finished_at=clock_timestamp()
        where actor=%s and request_key=%s and status='pending' returning run_id""",
        (encoded, digest, report["run_id"], actor, request_key)).fetchone()
    if not row:
        raise ValueError("ARCHIVE_RESERVATION_LOST")
    return digest


def history(conn, actor):
    return conn.execute("""select run_id,finished_at,report_hash,report->>'status' as status,
        report->>'evidence_hash' as evidence_hash,report->>'model' as model
        from genesis.council_runs where actor=%s and status='finished'
        order by finished_at desc limit 20""", (actor,)).fetchall()


def read(conn, actor, run_id):
    row = conn.execute("select report,report_hash from genesis.council_runs where actor=%s and run_id=%s and status='finished'",
                       (actor, run_id)).fetchone()
    if not row:
        return None
    return verify_report(row, run_id)


def _headline_sample(report):
    """Bounded archived sample; no assumptions about complete news coverage."""
    geo = report.get("geopolitics")
    if not isinstance(geo, dict) or geo.get("status") not in ("OBSERVED", "EMPTY"):
        return None
    rows = geo.get("headlines")
    if not isinstance(rows, list) or len(rows) > 20 or (geo["status"] == "OBSERVED") != bool(rows):
        return None
    result = {}
    ids = set()
    for row in rows:
        if not isinstance(row, dict):
            return None
        if any(not isinstance(row.get(k), str) or not row[k].strip() or len(row[k]) > limit
               for k, limit in (("id",64),("title",512),("source",160),("url",2048),("observedAt",64))):
            return None
        if row.get("clock") not in ("PUBLISHER_PUBLISHED","INDEX_FIRST_SEEN"):
            return None
        try:
            u = urlsplit(row["url"])
            clock = datetime.fromisoformat(row["observedAt"].replace("Z","+00:00"))
            finished = datetime.fromisoformat(report["finished_at"])
            if (u.scheme != "https" or not u.hostname or u.username or u.password or u.port
                    or clock.tzinfo is None or finished.tzinfo is None or clock > finished):
                return None
            key = urlunsplit((u.scheme,u.netloc.lower(),u.path or "/",u.query,""))
        except (ValueError, TypeError, KeyError):
            return None
        if key in result or row["id"] in ids:
            return None
        ids.add(row["id"])
        result[key] = (row["title"],row["source"],row["observedAt"],row["clock"])
    return result


def _compare_headlines(older, newer):
    a, b = _headline_sample(older), _headline_sample(newer)
    if a is None or b is None:
        return {"state":"UNAVAILABLE","before_count":None,"after_count":None,"added":None,
                "absent":None,"retained":None,"changed":None}
    common = a.keys() & b.keys()
    return {"state":"SAMPLE_COMPARISON","before_count":len(a),"after_count":len(b),
            "added":len(b.keys()-a.keys()),"absent":len(a.keys()-b.keys()),
            "retained":len(common),"changed":sum(a[key]!=b[key] for key in common)}


def compare_reports(older, newer):
    """Point-in-time archive comparison, not a forecast or a backtest."""
    try:
        first_finished = datetime.fromisoformat(older["finished_at"])
        second_started = datetime.fromisoformat(newer["started_at"])
        second_finished = datetime.fromisoformat(newer["finished_at"])
        if any(t.tzinfo is None for t in (first_finished, second_started, second_finished)):
            raise ValueError()
        if first_finished > second_started or second_started > second_finished:
            raise ValueError()
    except (KeyError, TypeError, ValueError):
        raise ValueError("NON_SEQUENTIAL_REPORTS") from None
    rows = []
    a = {r["id"]: r for r in older["observations"]}
    b = {r["id"]: r for r in newer["observations"]}
    if len(a) != len(older["observations"]) or len(b) != len(newer["observations"]):
        raise ValueError("AMBIGUOUS_OBSERVATIONS")
    for id in sorted(a.keys() | b.keys()):
        x, y = a.get(id, {}), b.get(id, {})
        state, delta = "UNAVAILABLE", None
        if x.get("status") == "OBSERVED" and y.get("status") == "OBSERVED":
            values = (x.get("value"), y.get("value"))
            same_identity = all(x.get(k) == y.get(k) for k in ("source", "sourceUrl", "unit", "detail"))
            if not same_identity or not x.get("period") or not y.get("period"):
                state = "INCOMPARABLE"
            elif not all(type(v) in (int, float) and isfinite(v) for v in values):
                state = "INCOMPARABLE"
            elif x["period"] > y["period"]:
                state = "OLDER_PERIOD_RETURNED"
            elif isfinite(values[1] - values[0]):
                delta = values[1] - values[0]
                state = ("UNCHANGED" if delta == 0 else "SAME_PERIOD_VALUE_CHANGED") if x["period"] == y["period"] else "NEW_PERIOD"
        rows.append({"id": id, "state": state, "delta": delta, "unit": y.get("unit") if delta is not None else None,
                     "before_period": x.get("period"), "after_period": y.get("period")})
    return {"schema":"veto-eye/memory-comparison/v1", "before_run_id":older["run_id"],
            "after_run_id":newer["run_id"], "before_finished_at":older["finished_at"],
            "after_finished_at":newer["finished_at"], "same_evidence_hash":older["evidence_hash"] == newer["evidence_hash"],
            "rows":rows, "headline_sample":_compare_headlines(older,newer), "decision":"WAIT", "authorizes_trade":False}


def compare(conn, actor, before_id, after_id):
    if before_id == after_id:
        raise ValueError("DISTINCT_RUNS_REQUIRED")
    before, after = read(conn, actor, before_id), read(conn, actor, after_id)
    if before is None or after is None:
        return None
    scopes = conn.execute("""select run_id,scope_hash from genesis.council_runs
        where actor=%s and status='finished' and run_id in (%s,%s)""",
        (actor, before_id, after_id)).fetchall()
    if len(scopes) != 2 or len({str(row["run_id"]) for row in scopes}) != 2 or len({row["scope_hash"] for row in scopes}) != 1:
        raise ValueError("INCOMPARABLE_SCOPE")
    return compare_reports(before, after)
