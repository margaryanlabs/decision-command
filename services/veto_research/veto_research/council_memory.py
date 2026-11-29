"""Actor-scoped research archive; never stores account positions or credentials."""
import json
from hashlib import sha256
from uuid import UUID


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
