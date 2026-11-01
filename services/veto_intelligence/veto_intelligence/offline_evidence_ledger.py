"""VETO ZERO: local, dependency-free prospective risk-forecast evidence ledger.

Records predictions *before* their outcome window, then resolves them later.
This is a LOCAL research receipt, not an independent timestamp authority,
exchange attestation, trading signal, or validated alpha.

CLI: PYTHONPATH=services/veto_intelligence python3 -m veto_intelligence.offline_evidence_ledger --help
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

PROTOCOL = "veto-zero-prospective-local-v1"
SYMBOLS = frozenset(("BTC", "ETH", "SOL"))
_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$")
_SHA = re.compile(r"^[a-f0-9]{64}$")
_GENESIS_HASH = "0" * 64


def utc(value: str | datetime) -> datetime:
    try:
        instant = datetime.fromisoformat(value.replace("Z", "+00:00")) if isinstance(value, str) else value
    except (ValueError, TypeError) as exc:
        raise ValueError("INVALID_UTC_TIMESTAMP") from exc
    if instant.tzinfo is None or instant.utcoffset() is None:
        raise ValueError("TIMEZONE_REQUIRED")
    return instant.astimezone(timezone.utc)


def iso(value: str | datetime) -> str:
    return utc(value).isoformat(timespec="microseconds").replace("+00:00", "Z")


def encode(value: dict) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def digest(value: dict) -> str:
    return hashlib.sha256(encode(value).encode("utf-8")).hexdigest()


def open_ledger(path: str | Path, *, create: bool = False) -> sqlite3.Connection:
    p = Path(path).expanduser()
    if not create and not p.is_file():
        raise ValueError("LEDGER_NOT_INITIALIZED")
    if create:
        p.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(str(p), isolation_level=None, timeout=10)
    db.execute("PRAGMA busy_timeout=10000")
    if create:
        db.execute("BEGIN IMMEDIATE")
        try:
            db.execute("CREATE TABLE IF NOT EXISTS ledger_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            db.execute("""CREATE TABLE IF NOT EXISTS ledger_events (
                seq INTEGER PRIMARY KEY, event_key TEXT NOT NULL UNIQUE,
                kind TEXT NOT NULL CHECK (kind IN ('FORECAST','OUTCOME')),
                created_at TEXT NOT NULL, payload TEXT NOT NULL,
                previous_hash TEXT NOT NULL, record_hash TEXT NOT NULL UNIQUE
            )""")
            db.execute("""CREATE TRIGGER IF NOT EXISTS ledger_reject_update
                BEFORE UPDATE ON ledger_events BEGIN SELECT RAISE(ABORT, 'APPEND_ONLY'); END""")
            db.execute("""CREATE TRIGGER IF NOT EXISTS ledger_reject_delete
                BEFORE DELETE ON ledger_events BEGIN SELECT RAISE(ABORT, 'APPEND_ONLY'); END""")
            db.execute("INSERT OR IGNORE INTO ledger_meta VALUES ('protocol', ?)", (PROTOCOL,))
            if db.execute("SELECT value FROM ledger_meta WHERE key='protocol'").fetchone()[0] != PROTOCOL:
                raise ValueError("WRONG_LEDGER_PROTOCOL")
            db.execute("COMMIT")
        except BaseException:
            db.execute("ROLLBACK")
            db.close()
            raise
    return db


def verify(db: sqlite3.Connection) -> dict:
    try:
        version = db.execute("SELECT value FROM ledger_meta WHERE key='protocol'").fetchone()
        if not version or version[0] != PROTOCOL:
            raise ValueError("WRONG_LEDGER_PROTOCOL")
        rows = db.execute("""SELECT seq,event_key,kind,created_at,payload,previous_hash,record_hash
            FROM ledger_events ORDER BY seq""").fetchall()
        previous = _GENESIS_HASH
        last_at: datetime | None = None
        keys: set[str] = set()
        forecasts: dict[str, dict] = {}
        for expected, (seq, key, kind, at, raw, prev, checksum) in enumerate(rows, 1):
            if seq != expected or prev != previous or key in keys:
                raise ValueError("LEDGER_CHAIN_BROKEN")
            keys.add(key)
            data = json.loads(raw)
            if not isinstance(data, dict) or raw != encode(data):
                raise ValueError("LEDGER_PAYLOAD_INVALID")
            clock = utc(at)
            if last_at is not None and clock < last_at:
                raise ValueError("NON_MONOTONIC_LOCAL_CLOCK")
            envelope = dict(seq=seq, event_key=key, kind=kind, created_at=at,
                            payload=data, previous_hash=prev)
            if digest(envelope) != checksum:
                raise ValueError("LEDGER_HASH_MISMATCH")
            if kind == "FORECAST":
                if key != "P:" + str(data.get("id")) or not isinstance(data.get("event_definition"), str) or not data["event_definition"].strip():
                    raise ValueError("LEDGER_PAYLOAD_INVALID")
                try:
                    if not (utc(data["asof_utc"]) <= clock < utc(data["target_utc"])):
                        raise ValueError("INVALID_FORECAST_CHRONOLOGY")
                    if any(type(data[p]) is not float or not math.isfinite(data[p]) or not 0 <= data[p] <= 1 for p in ("probability", "baseline")):
                        raise ValueError("INVALID_FORECAST_PROBABILITY")
                except (KeyError, TypeError) as exc:
                    raise ValueError("LEDGER_PAYLOAD_INVALID") from exc
                forecasts[data["id"]] = data
            elif kind == "OUTCOME":
                if key != "O:" + str(data.get("id")) or data.get("id") not in forecasts or type(data.get("event")) is not int or data["event"] not in (0, 1):
                    raise ValueError("LEDGER_OUTCOME_INVALID")
                if not (utc(forecasts[data["id"]]["target_utc"]) <= utc(data["observed_at_utc"]) <= clock):
                    raise ValueError("INVALID_OUTCOME_CHRONOLOGY")
            else:
                raise ValueError("UNKNOWN_LEDGER_EVENT")
            previous, last_at = checksum, clock
        return {"protocol": PROTOCOL, "records": len(rows), "chain_valid": True,
                "last_hash": previous, "timestamp_authority": "LOCAL_CLOCK_ONLY"}
    except (sqlite3.DatabaseError, json.JSONDecodeError, TypeError, KeyError) as exc:
        raise ValueError("LEDGER_INVALID_OR_UNREADABLE") from exc


def append(db: sqlite3.Connection, key: str, kind: str, payload: dict, now: datetime) -> dict:
    db.execute("BEGIN IMMEDIATE")
    try:
        verify(db)
        last = db.execute("SELECT seq,record_hash,created_at FROM ledger_events ORDER BY seq DESC LIMIT 1").fetchone()
        at = iso(now)
        if last and utc(at) < utc(last[2]):
            raise ValueError("NON_MONOTONIC_LOCAL_CLOCK")
        seq, prev = (last[0] + 1, last[1]) if last else (1, _GENESIS_HASH)
        record = dict(seq=seq, event_key=key, kind=kind, created_at=at,
                      payload=payload, previous_hash=prev)
        checksum = digest(record)
        db.execute("INSERT INTO ledger_events VALUES (?,?,?,?,?,?,?)",
                   (seq, key, kind, at, encode(payload), prev, checksum))
        db.execute("COMMIT")
        return {"seq": seq, "record_hash": checksum, "created_at": at, "type": kind}
    except BaseException:
        db.execute("ROLLBACK")
        raise


def record_forecast(db: sqlite3.Connection, *, forecast_id: str, symbol: str,
                    asof: str, target: str, probability: float, baseline: float,
                    model: str, source: str, event_definition: str,
                    source_sha256: str | None = None,
                    now: datetime | None = None) -> dict:
    moment = utc(now or datetime.now(timezone.utc))
    if not _ID.fullmatch(forecast_id) or symbol not in SYMBOLS:
        raise ValueError("INVALID_FORECAST_ID_OR_SYMBOL")
    if not _ID.fullmatch(model) or not source.strip() or len(source) > 300:
        raise ValueError("MODEL_OR_SOURCE_REQUIRED")
    if not event_definition.strip() or len(event_definition) > 500:
        raise ValueError("EVENT_DEFINITION_REQUIRED")
    if source_sha256 is not None and not _SHA.fullmatch(source_sha256):
        raise ValueError("INVALID_SOURCE_SHA256")
    if any(isinstance(p, bool) or not isinstance(p, (float, int)) or
           not math.isfinite(p) or not 0 <= p <= 1 for p in (probability, baseline)):
        raise ValueError("INVALID_PROBABILITY")
    if utc(asof) > moment or utc(target) <= moment or utc(target) <= utc(asof):
        raise ValueError("FORECAST_MUST_PRECEDE_FUTURE_TARGET")
    data = {"id": forecast_id, "symbol": symbol, "asof_utc": iso(asof),
            "target_utc": iso(target), "probability": float(probability),
            "baseline": float(baseline), "model": model, "source": source,
            "event_definition": event_definition,
            "source_sha256": source_sha256, "target_type": "PREDECLARED_BINARY_RISK_EVENT",
            "scientifically_validated": False, "trading_enabled": False}
    return append(db, "P:" + forecast_id, "FORECAST", data, moment)


def record_outcome(db: sqlite3.Connection, *, forecast_id: str, event: int,
                   observed_at: str, source: str, now: datetime | None = None) -> dict:
    moment = utc(now or datetime.now(timezone.utc))
    if not _ID.fullmatch(forecast_id) or type(event) is not int or event not in (0, 1):
        raise ValueError("INVALID_OUTCOME")
    if not source.strip() or len(source) > 300:
        raise ValueError("OUTCOME_SOURCE_REQUIRED")
    prediction = db.execute("SELECT payload FROM ledger_events WHERE event_key=? AND kind='FORECAST'",
                            ("P:" + forecast_id,)).fetchone()
    if prediction is None:
        raise ValueError("FORECAST_NOT_FOUND")
    target = utc(json.loads(prediction[0])["target_utc"])
    if utc(observed_at) < target or utc(observed_at) > moment:
        raise ValueError("OUTCOME_NOT_YET_OBSERVABLE")
    return append(db, "O:" + forecast_id, "OUTCOME",
                  {"id": forecast_id, "event": event, "observed_at_utc": iso(observed_at),
                   "source": source, "exchange_attested": False}, moment)


def report(db: sqlite3.Connection) -> dict:
    proof = verify(db)
    records = db.execute("SELECT kind,payload FROM ledger_events ORDER BY seq").fetchall()
    forecasts = {x["id"]: x for kind, raw in records if kind == "FORECAST"
                 for x in [json.loads(raw)]}
    outcomes = {x["id"]: x for kind, raw in records if kind == "OUTCOME"
                for x in [json.loads(raw)]}
    pairs = [(forecasts[k], v["event"]) for k, v in outcomes.items() if k in forecasts]
    model_brier = sum((f["probability"] - y) ** 2 for f, y in pairs) / len(pairs) if pairs else None
    baseline_brier = sum((f["baseline"] - y) ** 2 for f, y in pairs) / len(pairs) if pairs else None
    return {**proof, "forecasts": len(forecasts), "settled": len(pairs),
            "unsettled": len(forecasts) - len(pairs),
            "model_brier": model_brier, "baseline_brier": baseline_brier,
            "model_minus_baseline": model_brier - baseline_brier if pairs else None,
            "independently_timestamped": False, "source_data_attested": False,
            "scientifically_validated": False, "trade_execution_enabled": False,
            "conclusion": "DESCRIPTIVE_ONLY_NO_ALPHA_CLAIM"}


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO local prospective evidence (research only)")
    cli.add_argument("--db", required=True, help="Explicit local SQLite file; no server access")
    actions = cli.add_subparsers(dest="action", required=True)
    actions.add_parser("init")
    f = actions.add_parser("forecast")
    f.add_argument("--id", required=True)
    f.add_argument("--symbol", required=True, choices=sorted(SYMBOLS))
    f.add_argument("--asof", required=True, help="Last observable market timestamp, ISO UTC")
    f.add_argument("--target", required=True, help="FUTURE target window end, ISO UTC")
    f.add_argument("--probability", required=True, type=float)
    f.add_argument("--baseline", required=True, type=float)
    f.add_argument("--model", required=True)
    f.add_argument("--source", required=True)
    f.add_argument("--source-sha256")
    f.add_argument("--event-definition", required=True, help="Predeclared binary outcome rule (no post-hoc edits)")
    o = actions.add_parser("settle")
    o.add_argument("--id", required=True)
    o.add_argument("--event", required=True, type=int, choices=[0, 1])
    o.add_argument("--observed-at", required=True)
    o.add_argument("--source", required=True)
    actions.add_parser("verify")
    actions.add_parser("report")
    args = cli.parse_args(argv)
    try:
        db = open_ledger(args.db, create=args.action == "init")
        try:
            if args.action == "init":
                output = verify(db)
            elif args.action == "forecast":
                output = record_forecast(db, forecast_id=args.id, symbol=args.symbol,
                    asof=args.asof, target=args.target, probability=args.probability,
                    baseline=args.baseline, model=args.model, source=args.source,
                    source_sha256=args.source_sha256, event_definition=args.event_definition)
            elif args.action == "settle":
                output = record_outcome(db, forecast_id=args.id, event=args.event,
                    observed_at=args.observed_at, source=args.source)
            elif args.action == "verify":
                output = verify(db)
            else:
                output = report(db)
            print(json.dumps(output, sort_keys=True, ensure_ascii=False, indent=2))
            return 0
        finally:
            db.close()
    except (ValueError, sqlite3.DatabaseError) as exc:
        print(f"VETO ZERO rejected: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
