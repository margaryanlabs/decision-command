"""Durable, optional research-capture outbox; isolated from VETO trading.

A one-row ClickHouse journal insert is atomic, but a process can die after
HTTP acknowledgement and before the caller records success. This SQLite
outbox freezes the original capture bytes before any network I/O and replays
the SAME content on every retry. At-least-once delivery, not exactly once.
Never use this outbox to send orders or import it from the decision engine.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
from typing import Iterator, Sequence

from .belief_capture_journal import ResearchCapture, journal_row

RESEARCH_STATUS = "SHADOW"
PRODUCTION_DECISION_AUTHORITY = False

_SCHEMA = """
CREATE TABLE IF NOT EXISTS capture_outbox (
    capture_id TEXT PRIMARY KEY,
    payload_sha256 TEXT NOT NULL,
    capture_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('PENDING','DELIVERED')),
    inserted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at TEXT
);
CREATE INDEX IF NOT EXISTS capture_outbox_pending
    ON capture_outbox (status, inserted_at, capture_id);
"""


@dataclass(frozen=True)
class CaptureOutboxStatus:
    pending: int
    delivered: int
    production_decision_authority: bool = False


class CaptureOutbox:
    """Small single-node SQLite outbox; caller supplies a durable private path.

    Railway ephemeral disk is not acceptable for recovery. Mount a dedicated
    private persistent volume before enabling collection. No credentials are
    stored here. A digest is a corruption guard, not authentication.
    """

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        if str(self.path) == ":memory:":
            raise ValueError("volatile :memory: cannot guarantee capture recovery")
        if not self.path.parent.is_dir():
            raise ValueError("outbox parent must be an existing dedicated directory")
        if self.path.is_symlink():
            raise ValueError("outbox path must not be a symlink")
        self._db = sqlite3.connect(str(self.path), timeout=10, isolation_level=None)
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA synchronous=FULL")
        self._db.executescript(_SCHEMA)
        # Private file permissions are required: source market lineage may
        # contain commercially sensitive provider references.
        self.path.chmod(0o600)

    def close(self) -> None:
        self._db.close()

    def __enter__(self) -> CaptureOutbox:
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()

    @contextmanager
    def _transaction(self) -> Iterator[sqlite3.Connection]:
        self._db.execute("BEGIN IMMEDIATE")
        try:
            yield self._db
            self._db.commit()
        except BaseException:
            self._db.rollback()
            raise

    def freeze(self, capture: ResearchCapture) -> bool:
        """Persist before HTTP I/O. Never regenerate a capture for a retry.

        Returns True for a first insert and False for a bit-for-bit duplicate.
        Conflicting IDs/digests fail closed even after delivery.
        """
        validated = journal_row(capture)
        payload = json.dumps(
            {
                **validated,
                "event_observed_at": capture.event_observed_at.isoformat(),
                "available_at": capture.available_at.isoformat(),
            },
            sort_keys=True, separators=(",", ":"), allow_nan=False,
        )
        with self._transaction() as db:
            existing = db.execute(
                "SELECT payload_sha256, capture_json FROM capture_outbox WHERE capture_id = ?",
                (capture.capture_id,),
            ).fetchone()
            if existing is not None:
                if existing != (capture.payload_sha256, payload):
                    raise ValueError("conflicting repeated capture ID in durable outbox")
                return False
            db.execute(
                "INSERT INTO capture_outbox(capture_id,payload_sha256,capture_json,status)"
                " VALUES (?,?,?,'PENDING')",
                (capture.capture_id, capture.payload_sha256, payload),
            )
        return True

    def pending(self, *, limit: int = 100) -> tuple[ResearchCapture, ...]:
        if not isinstance(limit, int) or isinstance(limit, bool) or not 1 <= limit <= 1000:
            raise ValueError("pending batch must be 1..1000")
        rows = self._db.execute(
            "SELECT capture_id,payload_sha256,capture_json FROM capture_outbox"
            " WHERE status='PENDING' ORDER BY inserted_at,capture_id LIMIT ?",
            (limit,),
        ).fetchall()
        captures = []
        for ident, digest, raw in rows:
            value = json.loads(raw)
            if ident != value["capture_id"] or digest != value["payload_sha256"]:
                raise ValueError("durable capture identity mismatch")
            if sha256(value["payload_json"].encode()).hexdigest() != digest:
                raise ValueError("durable payload checksum mismatch")
            envelope = json.loads(value["payload_json"])
            captures.append(ResearchCapture(
                capture_id=ident, payload_sha256=digest,
                instrument_id=value["instrument_id"],
                horizon=value["horizon"], episode_id=value["episode_id"],
                event_observed_at=datetime.fromisoformat(value["event_observed_at"]),
                available_at=datetime.fromisoformat(value["available_at"]),
                regime=envelope["regime"],
                regime_model_version=envelope["regime_model_version"],
                feature_count=len(envelope["features"]),
                payload_json=value["payload_json"],
            ))
        return tuple(captures)

    def delivered(self, capture: ResearchCapture) -> bool:
        """Acknowledge after and only after ClickHouse accepts the frozen row."""
        journal_row(capture)
        with self._transaction() as db:
            current = db.execute(
                "SELECT payload_sha256,status FROM capture_outbox WHERE capture_id = ?",
                (capture.capture_id,),
            ).fetchone()
            if current is None or current[0] != capture.payload_sha256:
                raise ValueError("cannot acknowledge unknown/changed capture")
            if current[1] == "DELIVERED":
                return False
            db.execute(
                "UPDATE capture_outbox SET status='DELIVERED',"
                " delivered_at=CURRENT_TIMESTAMP WHERE capture_id=?",
                (capture.capture_id,),
            )
            return True

    def stats(self) -> CaptureOutboxStatus:
        rows = dict(self._db.execute(
            "SELECT status,COUNT(*) FROM capture_outbox GROUP BY status"
        ).fetchall())
        return CaptureOutboxStatus(
            pending=rows.get("PENDING", 0),
            delivered=rows.get("DELIVERED", 0),
        )


@dataclass(frozen=True)
class OutboxFlushResult:
    acknowledged: int
    still_pending: int
    research_status: str = RESEARCH_STATUS
    production_decision_authority: bool = False


async def flush_research_capture_outbox(
    outbox: CaptureOutbox, publisher: object, *, maximum_rows: int = 100,
) -> OutboxFlushResult:
    """Explicit, bounded network drain; an HTTP error leaves rows pending.

    The surrounding *separate* observer must catch errors, back off, and
    alert. This function itself never suppresses failures, and never uses
    realtime market traffic as a prerequisite for live trading.
    """
    from .belief_vintage_publisher import publish_frozen_atomic_capture

    if not isinstance(maximum_rows, int) or isinstance(maximum_rows, bool) or not 1 <= maximum_rows <= 1000:
        raise ValueError("maximum_rows must be 1..1000")
    delivered = 0
    for capture in outbox.pending(limit=maximum_rows):
        # Delivery is at-least-once, with exact frozen capture hashes. The
        # ClickHouse reader deduplicates identical capture IDs.
        await publish_frozen_atomic_capture(publisher, capture)
        outbox.delivered(capture)
        delivered += 1
    return OutboxFlushResult(
        acknowledged=delivered, still_pending=outbox.stats().pending,
    )
