from dataclasses import asdict
from datetime import UTC, datetime
import logging
import os
import signal
from threading import Event

from psycopg import Error as DatabaseError

from . import db
from .market import canonical, digest, read_snapshot
from .objects import configured_objects
from .study import MODEL_VERSION, STUDY_VERSION, Protocol, run_study, train_challenger

VERSION_BY_JOB = {"wait_study": STUDY_VERSION, "outcome_challenger": MODEL_VERSION}
log = logging.getLogger("genesis.worker")


def execute(job, manifest, objects, revision):
    version = VERSION_BY_JOB[job["kind"]]
    if job["protocol_version"] != version or manifest["id"] != job["dataset_id"]:
        raise ValueError("unexpected protocol or snapshot version")
    hashes = manifest["objects"]
    if set(hashes) != {"bars", "funding"}:
        raise ValueError("snapshot missing objects")
    bars, funding = read_snapshot({name: objects.get(checksum) for name, checksum in hashes.items()})
    if len(bars) != manifest["bars"] or len(funding) != manifest["settlements"]:
        raise ValueError("snapshot counts differ from manifest")
    protocol = Protocol(**job["specification"]["protocol"])
    if job["kind"] == "wait_study":
        result = run_study(bars, funding, protocol)
        synopsis = {"windows": result["windows"], "opportunity_count": len(result["opportunities"])}
    else:
        result = train_challenger(bars, funding, protocol)
        synopsis = {"evaluation": result["evaluation"], "model_state": "CANDIDATE"}
    artifact_hash = objects.put(canonical(result))
    passport = {"version": 1, "study": version, "dataset_id": manifest["id"],
                "specification_hash": digest(canonical(job["specification"])), "source_commit": revision,
                "artifact_hash": artifact_hash, "scope": {k: manifest[k] for k in ("venue","symbol","market","interval")},
                "protocol": asdict(protocol), "summary": synopsis}
    evidence = {**passport, "passport_hash": objects.put(canonical(passport))}
    model = None
    if job["kind"] == "outcome_challenger":
        model = {"id": evidence["passport_hash"], "artifact": artifact_hash, "evaluation": result["evaluation"],
                 "trained_until_ms": result["evaluation"]["train_stop_ms"]}
    return evidence, model


def work_once(objects, revision, connect_db=db.connect):
    with db.session(connect_db=connect_db) as conn:
        job = db.claim(conn)
    if job is None:
        return False
    try:
        with db.session(connect_db=connect_db) as conn:
            manifest = conn.execute("select manifest from genesis.datasets where id=%s", (job["dataset_id"],)).fetchone()["manifest"]
        evidence, model = execute(job, manifest, objects, revision)
    except ValueError:
        with db.session(connect_db=connect_db) as conn:
            db.finish(conn, job, failure="INPUT_OR_EVIDENCE_REJECTED")
        log.warning("research_input_rejected job=%s", job["id"])
    except Exception:
        # Leave the lease in place. A temporary failure must not publish a partial result.
        log.warning("research_attempt_deferred job=%s", job["id"])
    else:
        with db.session(connect_db=connect_db) as conn:
            stored = db.finish(conn, job, evidence=evidence, model=model)
        log.info("research_result job=%s stored=%s",job["id"],stored)
    return True


def main():
    import re
    logging.basicConfig(level=logging.INFO)
    revision = os.getenv("RENDER_GIT_COMMIT") or os.getenv("VETO_RESEARCH_REVISION", "")
    if not re.fullmatch("[0-9a-f]{40}", revision):
        raise RuntimeError("pin the deployed source revision")
    objects = configured_objects()
    stopped = Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stopped.set())
    # Optional observation loop; existing research jobs retain priority.
    from . import continuous_market, observatory
    observer = continuous_market.ObservationLoop(objects, revision)
    next_heartbeat = 0
    while not stopped.is_set():
        now = datetime.now(UTC).timestamp()
        try:
            busy = work_once(objects, revision)
            if now >= next_heartbeat:
                log.info("research_worker_heartbeat")
                observatory.capture_heartbeat(revision)
                next_heartbeat = now + 60
            if not busy and not stopped.is_set():
                observer.tick()
            stopped.wait(0.2 if busy else 3)
        except DatabaseError:
            log.warning("research_database_unavailable")
            stopped.wait(10)


if __name__ == "__main__":
    main()
