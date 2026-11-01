"""VETO ZERO: settle a prior forecast from two preserved closed-candle snapshots.

Research-only derived binary label. Provider timestamps are not independently
attested, and local snapshots may be replaced by a privileged operator.
"""
from __future__ import annotations

import argparse
import json
import math
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

from veto_intelligence.offline_risk_forecaster import EVENT_RULE, HOUR_MS, features, read_candles, _utc


def settle_from_snapshots(db_path: str | Path, *, forecast_id: str,
                          before_path: str | Path, after_path: str | Path,
                          now: datetime | None = None) -> dict:
    if Path(before_path).resolve() == Path(after_path).resolve():
        raise ValueError("SEPARATE_SOURCE_SNAPSHOTS_REQUIRED")
    clock = now or datetime.now(timezone.utc)
    if clock.tzinfo is None or clock.utcoffset() is None:
        raise ValueError("NOW_MUST_BE_AWARE")
    from veto_intelligence.offline_evidence_ledger import open_ledger, record_outcome, verify
    db = open_ledger(db_path)
    try:
        verify(db)
        row = db.execute("SELECT payload FROM ledger_events WHERE event_key=? AND kind='FORECAST'",
                         ("P:" + forecast_id,)).fetchone()
        if row is None:
            raise ValueError("FORECAST_NOT_FOUND")
        record = json.loads(row[0])
        if record.get("event_definition") != EVENT_RULE or record.get("target_type") != "PREDECLARED_BINARY_RISK_EVENT":
            raise ValueError("UNSUPPORTED_FROZEN_EVENT_DEFINITION")
        if record.get("id") != forecast_id or record.get("model") != "VETO_ZERO_E2A_STYLE_V1":
            raise ValueError("MODEL_AND_FORECAST_ID_MISMATCH")
        asof = _utc(record["asof_utc"])
        target = _utc(record["target_utc"])
        if int((target-asof).total_seconds()) != 3600 or target > clock.astimezone(timezone.utc):
            raise ValueError("TARGET_NOT_MATURE")
        before, fingerprint = read_candles(before_path)
        if record.get("source_sha256") != fingerprint:
            raise ValueError("PREDICTION_INPUT_FINGERPRINT_MISMATCH")
        asof_ms = int(asof.timestamp()*1000)
        if before[-1].closed_ms != asof_ms:
            raise ValueError("SNAPSHOT_NOT_ORIGINAL_ASOF")
        after, after_sha = read_candles(after_path)
        # Provider history can be revised or replaced. Reconcile EVERY candle
        # shared by the immutable original forecast source and later snapshot,
        # not just the latest candle used as the price denominator. Rolling
        # market history may discard the oldest bars; require at least the 25
        # overlapping candles needed to substantiate the trailing RMS event.
        originals = {bar.closed_ms: bar for bar in before}
        overlap = [bar for bar in after if bar.closed_ms in originals]
        if len(overlap) < 25 or any(bar != originals[bar.closed_ms] for bar in overlap):
            raise ValueError("CANDLE_SEQUENCE_NOT_RECONCILED")
        old = next((b for b in after if b.closed_ms == asof_ms), None)
        future = next((b for b in after if b.closed_ms == asof_ms + HOUR_MS), None)
        if old is None or future is None or old != before[-1]:
            raise ValueError("CANDLE_SEQUENCE_NOT_RECONCILED")
        _, sigma = features(before, len(before)-1)
        event = int(abs(math.log(future.close / old.close)) > 1.5*sigma)
        source = "local public-format OHLCV snapshot SHA256:" + after_sha
        receipt = record_outcome(db, forecast_id=forecast_id, event=event,
                                 observed_at=record["target_utc"], source=source, now=clock)
        return {**receipt, "binary_event": event, "target_utc": record["target_utc"],
                "baseline_sigma": sigma, "source_sha256": after_sha,
                "source_attested": False, "scientifically_validated": False,
                "trade_execution_authorized": False}
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description="VETO ZERO: resolve past one-hour risk event from preserved candle snapshots")
    cli.add_argument("--db", required=True)
    cli.add_argument("--id", required=True)
    cli.add_argument("--before", required=True, help="Exact saved candle file used to record original forecast")
    cli.add_argument("--after", required=True, help="New later closed-candle snapshot including next 1h candle")
    args = cli.parse_args(argv)
    try:
        receipt = settle_from_snapshots(args.db, forecast_id=args.id,
                                        before_path=args.before, after_path=args.after)
        print(json.dumps(receipt, indent=2, sort_keys=True))
        return 0
    except (ValueError, OSError, sqlite3.DatabaseError, KeyError) as exc:
        print("VETO ZERO settle rejected: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
