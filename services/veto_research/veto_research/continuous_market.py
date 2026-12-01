"""Optional hourly observer on the existing Genesis worker.

One durable reservation per asset/hour, across process restarts and replicas.
No private user data, no LLM, no training, no order path.
"""
from __future__ import annotations

import logging
import os
from time import monotonic

import httpx

from . import db, market_brief as mb

log = logging.getLogger("genesis.market_observation")
POLL_SECONDS = 30
SETTLE_MS = 90_000
END_GUARD_MS = 120_000
MAX_PRE_IO_ATTEMPTS = 2
PILOT_MODE = "RULE_BASED"


def enabled():
    return (os.getenv("VETO_CONTINUOUS_MARKET_ENABLED") == "true"
            and os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") == "true")


def target_hour(now):
    # Do not start while the source may still be finalizing the closed candle.
    hour = now // mb.STEP * mb.STEP
    return hour if SETTLE_MS <= now-hour < mb.STEP-END_GUARD_MS else None


def reserve(conn, symbol, observed_ms, revision):
    """Commit reservation before provider I/O; no transaction held over the network."""
    return conn.execute("""
        insert into genesis.market_observations(symbol,observed_ms,source_commit)
        values (%s,%s,%s) on conflict(symbol,observed_ms) do nothing
        returning observed_ms
    """, (symbol, observed_ms, revision)).fetchone() is not None


def previous(conn, symbol, observed_ms):
    row = conn.execute("""
        select artifact_id,evidence_id,raw_sha256,observed_ms,
            ceil(extract(epoch from finished_at)*1000)::bigint as available_ms
        from genesis.market_observations
        where symbol=%s and observed_ms<%s and state='complete'
        order by observed_ms desc limit 1
    """, (symbol, observed_ms)).fetchone()
    return row


def complete(conn, symbol, observed_ms, result, elapsed_ms):
    ev = result["evidence"]
    if (result["context"] != mb.scope(symbol) or result["mode"] != PILOT_MODE
            or ev["observation_time_ms"] != observed_ms):
        raise ValueError("source context or observation hour changed")
    row = conn.execute("""
        update genesis.market_observations
        set state='complete',finished_at=clock_timestamp(),artifact_id=%s,
            evidence_id=%s,raw_sha256=%s,elapsed_ms=%s
        where symbol=%s and observed_ms=%s and state='reserved'
        returning observed_ms
    """, (result["artifact_id"], ev["id"], ev["raw_sha256"], elapsed_ms,
          symbol, observed_ms)).fetchone()
    if row is None:
        raise RuntimeError("observation reservation lost")


def fail(conn, symbol, observed_ms, code, elapsed_ms):
    conn.execute("""
        update genesis.market_observations
        set state='failed',finished_at=clock_timestamp(),failure_code=%s,elapsed_ms=%s
        where symbol=%s and observed_ms=%s and state='reserved'
    """, (code, elapsed_ms, symbol, observed_ms))


def verify_worker_capture(store, result, prior):
    """Recheck persisted source and full lifecycle before publishing to the DB."""
    from .market import digest
    from .activation_receipt import verify
    from .capture_integrity import verify_current_capture
    e = result["evidence"]
    raw = store.get(e["raw_sha256"], max_bytes=mb.MAX_BYTES)
    if len(raw) > mb.MAX_BYTES or digest(raw) != e["raw_sha256"]:
        raise ValueError("current source checksum mismatch")
    rebuilt = mb.analyze(result["context"]["instrument"], raw, e["request_time_ms"],
                         e["ingestion_time_ms"], include_regime=True)
    for field in ("kind", "version", "mode", "context", "facts", "evidence", "hypothesis", "decision", "timeframe_alignment"):
        if rebuilt[field] != result[field]:
            raise ValueError("current capture computation mismatch")
    verify(result, rebuilt, require_all=True)
    previous = ({**prior, "completed_ms":prior["available_ms"]} if prior else None)
    verify_current_capture(store, result, rebuilt, previous)


def observe_one(symbol, observed_ms, revision, objects, client, *,
                session=db.session, clock=mb.now_ms, timer=monotonic):
    if not enabled():
        return "DISABLED"
    mb.scope(symbol)
    if target_hour(clock()) != observed_ms:
        return "HOUR_CHANGED"
    # Only this phase can be retried: no provider I/O has happened yet.
    # If the reservation commit was ambiguous, another reservation still deduplicates.
    try:
        with session() as conn:
            if not reserve(conn, symbol, observed_ms, revision):
                return "ALREADY_RESERVED"
            prior = previous(conn, symbol, observed_ms)
    except Exception as exc:
        log.warning("market_observation_reservation_unavailable symbol=%s error_type=%s",symbol,type(exc).__name__)
        return "RESERVATION_UNAVAILABLE"
    started = timer()
    watch_count = None
    try:
        if target_hour(clock()) != observed_ms:
            raise ValueError("observation window changed before acquisition")
        result = mb.run(symbol, client=client, objects=objects,
                        previous_id=prior["artifact_id"] if prior else None, clock=clock, track_memory=True,
                        previous_available_ms=prior["available_ms"] if prior else None,previous_index=prior)
        verify_worker_capture(objects, result, prior)
        elapsed = round(max(0, timer()-started)*1000, 2)
        if clock()//mb.STEP*mb.STEP != observed_ms:
            raise ValueError("observation crossed hourly boundary")
        with session() as conn:
            complete(conn, symbol, observed_ms, result, elapsed)
            # Optional Sentinel uses the same completed-observation transaction.
            # Savepoint isolates optional missing schema or policy errors.
            from . import scenario_sentinel
            if scenario_sentinel.enabled():
                try:
                    with conn.transaction():
                        watch_count = scenario_sentinel.publish(conn,result)
                except Exception as exc:
                    watch_count = None
                    log.warning("sentinel_observation_unavailable symbol=%s error_type=%s",symbol,type(exc).__name__)
    except Exception as exc:
        elapsed = round(max(0, timer()-started)*1000, 2)
        code = ("SOURCE_HTTP" if isinstance(exc, httpx.HTTPError) else
                "EVIDENCE_REJECTED" if isinstance(exc, (ValueError, TypeError, KeyError, ArithmeticError))
                else "STORAGE_OR_RUNTIME")
        try:
            with session() as conn:
                fail(conn, symbol, observed_ms, code, elapsed)
        except Exception:
            # Durable reservation may remain after a DB failure; never auto-repeat.
            log.warning("market_observation_finish_unavailable symbol=%s observed_ms=%s", symbol, observed_ms)
            return "FINISH_UNAVAILABLE"
        log.warning("market_observation_failed symbol=%s observed_ms=%s code=%s elapsed_ms=%s",
                    symbol, observed_ms, code, elapsed)
        return "FAILED"
    if watch_count is not None:
        log.info("sentinel_observation_processed symbol=%s observed_ms=%s watches=%s",symbol,observed_ms,watch_count)
    elif not scenario_sentinel.enabled():
        log.info("sentinel_observation_disabled symbol=%s observed_ms=%s",symbol,observed_ms)
    log.info("market_observation_complete symbol=%s observed_ms=%s artifact_id=%s evidence_id=%s "
             "bars=%s freshness_ms=%s evolution=%s elapsed_ms=%s provider_requests=1 llm_calls=0 training_runs=0",
             symbol, observed_ms, result["artifact_id"], result["evidence"]["id"],
             result["evidence"]["bar_count"], result["evidence"]["freshness_ms"],
             result["evolution"]["status"], elapsed)
    memory = result["financial_memory"]
    log.info("financial_memory_receipt symbol=%s observed_ms=%s active=%s resolved=%s gaps=%s",
             symbol, observed_ms, len(memory["active"]), len(memory["resolved_now"]),
             memory["missing_hourly_observations"])
    return "COMPLETE"


class ObservationLoop:
    def __init__(self, objects, revision, *, clock=mb.now_ms, timer=monotonic,
                 client_factory=httpx.Client, session=db.session):
        self.objects, self.revision = objects, revision
        self.clock, self.timer = clock, timer
        self.client_factory, self.session = client_factory, session
        self.next_poll = 0.0
        self.hour = None
        self.index = 0
        self.pre_io_attempts = 0

    def has_pending_hour(self):
        if not enabled():
            return False
        hour = target_hour(self.clock())
        return hour is not None and (hour != self.hour or self.index < len(mb.SYMBOLS))

    def tick(self):
        if not enabled():
            return "DISABLED"
        now = self.timer()
        if now < self.next_poll:
            return "THROTTLED"
        self.next_poll = now + POLL_SECONDS
        hour = target_hour(self.clock())
        if hour is None:
            return "SETTLING"
        if hour != self.hour:
            self.hour, self.index = hour, 0
            self.pre_io_attempts = 0
        if self.index >= len(mb.SYMBOLS):
            return "HOUR_DONE"
        symbol = mb.SYMBOLS[self.index]
        try:
            with self.client_factory(timeout=8, follow_redirects=False, trust_env=False) as client:
                status = observe_one(symbol, hour, self.revision, self.objects, client,
                                     session=self.session, clock=self.clock, timer=self.timer)
        except Exception as exc:
            # Unknown phase: never retry possible provider I/O.
            log.warning("market_observation_unavailable symbol=%s error_type=%s",
                        symbol, type(exc).__name__)
            status = "UNAVAILABLE"
        if status == "RESERVATION_UNAVAILABLE":
            self.pre_io_attempts += 1
            if self.pre_io_attempts < MAX_PRE_IO_ATTEMPTS:
                return status
        self.index += 1
        self.pre_io_attempts = 0
        return status


def schedule_iteration(observer, work, stopped):
    """Reserve bounded observation turns before claiming another research job.

    No additional thread, service, or simultaneous provider calls. A running
    research job cannot be preempted, and missing hours are not backfilled.
    """
    if stopped.is_set():
        return 0.0
    observer.tick()
    if stopped.is_set():
        return 0.0
    if observer.has_pending_hour():
        return 3.0
    return 0.2 if work() else 3.0
