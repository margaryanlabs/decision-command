"""Actor-scoped research archive; never stores account positions or credentials."""
import json
from hashlib import sha256
from uuid import UUID


def report_digest(report):
    encoded = json.dumps(report, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
    if len(encoded.encode("utf-8")) > 250000:
        raise ValueError("REPORT_TOO_LARGE")
    return sha256(encoded.encode("utf-8")).hexdigest(), encoded


def reserve(conn, actor, request_key, scope_hash, budget, quota):
    # Serialize reservations for this actor; never keep the lock during model calls.
    conn.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (str(actor),))
    existing = conn.execute("select scope_hash,status,report from genesis.council_runs where actor=%s and request_key=%s",
                            (actor, request_key)).fetchone()
    if existing:
        if existing["scope_hash"] != scope_hash:
            raise ValueError("COUNCIL_REQUEST_CONFLICT")
        return ("REPLAY", existing["report"]) if existing["status"] == "finished" else ("PENDING", None)
    for _ in range(budget):
        if not quota(conn, actor, "copilot", 30):
            raise OverflowError("AI_QUOTA")
    conn.execute("insert into genesis.council_runs(actor,request_key,scope_hash) values (%s,%s,%s)",
                 (actor, request_key, scope_hash))
    return "RESERVED", None


def finish(conn, actor, request_key, report):
    digest, encoded = report_digest(report)
    if report.get("authorizes_trade") is not False or report.get("decision") != "WAIT":
        raise ValueError("INVALID_RESEARCH_REPORT")
    UUID(report["run_id"])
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
    digest, _ = report_digest(row["report"])
    if digest != row["report_hash"]:
        raise ValueError("ARCHIVE_HASH_MISMATCH")
    return row["report"]


def recover(conn, actor, request_key):
    """Read-only recovery. Never reserves quota or retries an uncertain provider call."""
    row = conn.execute("""select status,report,report_hash,
        (created_at <= clock_timestamp() - interval '10 minutes') as expired
        from genesis.council_runs where actor=%s and request_key=%s""",
        (actor, request_key)).fetchone()
    if row is None:
        return {"recovery_status": "NOT_FOUND"}
    if row["status"] == "pending":
        return {"recovery_status": "STALE" if row["expired"] else "PENDING"}
    if row["status"] != "finished" or not isinstance(row["report"], dict):
        raise ValueError("ARCHIVE_INVALID_STATE")
    digest, _ = report_digest(row["report"])
    if digest != row["report_hash"]:
        raise ValueError("ARCHIVE_HASH_MISMATCH")
    return {"recovery_status": "SAVED", "report": {**row["report"], "archive_status": "SAVED"}}
