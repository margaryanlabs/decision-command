"""G2 real-source acceptance, two explicitly invoked consecutive hourly captures.
No production DB, external model, trading, scheduler, or automatic waiting.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
from time import monotonic

import httpx

from . import market_brief as mb
from .market import canonical, digest
from .objects import FilesystemObjects

VERSION = "live-sequence-acceptance-v2"


def verify_first_capture(store, receipt_id, revision, hour):
    """Rebuild every first-capture fact and memory before any second provider I/O."""
    from .financial_memory import advance
    raw = store.get(receipt_id, max_bytes=64 * 1024)
    if digest(raw) != receipt_id:
        raise ValueError("first receipt checksum mismatch")
    previous = json.loads(raw)
    if (previous.get("version") != VERSION or previous.get("status") != "FIRST_CAPTURED"
            or previous.get("source_commit") != revision or previous.get("observed_ms") != hour - mb.STEP
            or previous.get("source") != mb.SOURCE or previous.get("previous_receipt") is not None
            or previous.get("llm_calls") != 0 or previous.get("training_runs") != 0
            or previous.get("database_verified") is not False
            or set(previous.get("symbols", {})) != set(mb.SYMBOLS)):
        raise ValueError("same revision and immediately preceding complete first capture required")
    for symbol, row in previous["symbols"].items():
        completed = row["completed_ms"]
        if type(completed) is not int or not previous["observed_ms"] <= completed < hour:
            raise ValueError("previous publication did not precede evaluation close")
        artifact = store.get(row["artifact_id"], max_bytes=256 * 1024)
        if digest(artifact) != row["artifact_id"]:
            raise ValueError("prior artifact checksum mismatch")
        b = json.loads(artifact)
        e = b["evidence"]
        if (b["context"] != mb.scope(symbol) or e["id"] != row["evidence_id"]
                or e["observation_time_ms"] != previous["observed_ms"]
                or e["ingestion_time_ms"] > completed or e["raw_sha256"] != row["raw_sha256"]
                or e["bar_count"] != row["bar_count"] or e["freshness_ms"] != row["freshness_ms"]):
            raise ValueError("prior observation identity mismatch")
        source = store.get(e["raw_sha256"], max_bytes=mb.MAX_BYTES)
        if digest(source) != e["raw_sha256"]:
            raise ValueError("prior source checksum mismatch")
        rebuilt = mb.analyze(symbol, source, e["request_time_ms"], e["ingestion_time_ms"], include_regime=True)
        for field in ("kind","version","mode","context","facts","evidence","hypothesis","decision","timeframe_alignment"):
            if rebuilt[field] != b[field]:
                raise ValueError("first capture computation mismatch")
        from .activation_receipt import verify
        verify(b, rebuilt, require_all=True)
        expected = advance(rebuilt, None)
        if (b["financial_memory"] != expected or row["memory_counts_now"] != expected["counts_now"]
                or b["evolution"] != mb.compare(rebuilt, None)):
            raise ValueError("first capture memory mismatch")
    return previous


def verify_current_capture(store, brief, rebuilt, prior=None):
    """Read back the exact stored brief and recompute both lifecycle projections."""
    from .financial_memory import advance
    artifact_id = brief["artifact_id"]
    artifact = store.get(artifact_id, max_bytes=256 * 1024)
    if digest(artifact) != artifact_id or artifact != canonical({k:v for k,v in brief.items() if k != "artifact_id"}):
        raise ValueError("current artifact content mismatch")
    previous, available = None, None
    if prior:
        # First-capture verifier has already replayed the prior receipt before I/O.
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--previous-receipt", help="SHA256 from first capture, in the same local store")
    args = parser.parse_args()
    if os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        parser.error("explicit Binance.US source approval required")
    if os.getenv("VETO_GLOBAL_CONTEXT_SOURCE_APPROVED") == "true":
        parser.error("disable optional macro context for this isolated gate")
    root = Path(__file__).resolve().parents[3]
    revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        parser.error("exact checkout required")
    if subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=no"], cwd=root, text=True).strip():
        parser.error("tracked checkout must be clean")
    args.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not args.directory.is_dir() or args.directory.stat().st_mode & 0o077 or args.directory.stat().st_uid != os.getuid():
        parser.error("use a private owner-only local directory")
    store = FilesystemObjects(args.directory / "objects")
    now = mb.now_ms()
    hour = now // mb.STEP * mb.STEP
    if not 90_000 <= now - hour <= mb.STEP - 120_000:
        parser.error("capture outside candle-settlement and boundary guard")
    previous = None
    if args.previous_receipt:
        try:
            previous = verify_first_capture(store, args.previous_receipt, revision, hour)
        except (ValueError, KeyError, TypeError, OSError, AttributeError) as exc:
            parser.error("invalid first capture: " + type(exc).__name__)
    results = {}
    with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
        for symbol in mb.SYMBOLS:
            prior = previous["symbols"][symbol] if previous else {}
            start = monotonic()
            b = mb.run(symbol, client=client, objects=store, track_memory=True,
                       previous_id=prior.get("artifact_id"), previous_available_ms=prior.get("completed_ms"))
            completed = mb.now_ms()
            e = b["evidence"]
            if e["observation_time_ms"] != hour or not hour <= e["ingestion_time_ms"] <= completed < hour + mb.STEP:
                raise ValueError("capture crossed hourly boundary")
            if b["decision"] != "WAIT" or b["context"] != mb.scope(symbol):
                raise ValueError("unexpected decision or scope")
            from .activation_receipt import verify
            raw = store.get(e["raw_sha256"], max_bytes=mb.MAX_BYTES)
            if digest(raw) != e["raw_sha256"]:
                raise ValueError("current source checksum mismatch")
            rebuilt = mb.analyze(symbol, raw, e["request_time_ms"], e["ingestion_time_ms"], include_regime=True)
            for field in ("kind","version","mode","context","facts","evidence","hypothesis","decision","timeframe_alignment"):
                if rebuilt[field] != b[field]:
                    raise ValueError("current capture computation mismatch")
            verify(b, rebuilt, require_all=True)
            memory = verify_current_capture(store, b, rebuilt, prior)
            if previous and (b["evolution"]["previous_evidence_id"] != prior["evidence_id"]
                    or memory["previous_memory_evidence_id"] != prior["evidence_id"]
                    or memory["missing_hourly_observations"] != 0):
                raise ValueError("sequential memory lineage failed")
            results[symbol] = {"artifact_id": b["artifact_id"], "evidence_id": e["id"],
                               "raw_sha256": e["raw_sha256"], "completed_ms": completed,
                               "bar_count": e["bar_count"], "freshness_ms": e["freshness_ms"],
                               "elapsed_ms": round((monotonic() - start) * 1000, 2),
                               "memory_counts_now": memory["counts_now"]}
    report = {"version": VERSION, "source_commit": revision, "observed_ms": hour,
              "status": "SEQUENCE_CAPTURED" if previous else "FIRST_CAPTURED",
              "previous_receipt": args.previous_receipt, "symbols": results,
              "source": mb.SOURCE, "llm_calls": 0, "training_runs": 0,
              "database_verified": False, "quality_claim": "NOT_ESTABLISHED"}
    receipt = store.put(canonical(report))
    print(json.dumps({"receipt_id": receipt, **report}, sort_keys=True))


if __name__ == "__main__":
    main()
