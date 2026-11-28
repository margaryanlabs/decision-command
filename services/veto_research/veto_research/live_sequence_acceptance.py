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

VERSION = "live-sequence-acceptance-v1"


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
        raw = store.get(args.previous_receipt, max_bytes=64 * 1024)
        previous = json.loads(raw)
        if (previous.get("version") != VERSION or previous.get("status") != "FIRST_CAPTURED"
                or previous.get("source_commit") != revision or previous.get("observed_ms") != hour - mb.STEP
                or set(previous.get("symbols", {})) != set(mb.SYMBOLS)):
            parser.error("same revision and immediately preceding complete first capture required")
        for symbol, row in previous["symbols"].items():
            if not previous["observed_ms"] <= row["completed_ms"] < hour:
                parser.error("previous publication did not precede evaluation close")
            b = json.loads(store.get(row["artifact_id"], max_bytes=256 * 1024))
            e = b["evidence"]
            if (b["context"] != mb.scope(symbol) or e["id"] != row["evidence_id"]
                    or e["observation_time_ms"] != previous["observed_ms"]
                    or e["ingestion_time_ms"] > row["completed_ms"]
                    or b["financial_memory"]["current_evidence_id"] != e["id"]):
                parser.error("prior observation identity mismatch")
    results = {}
    with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
        for symbol in mb.SYMBOLS:
            prior = previous["symbols"][symbol] if previous else {}
            start = monotonic()
            b = mb.run(symbol, client=client, objects=store, track_memory=True,
                       previous_id=prior.get("artifact_id"), previous_available_ms=prior.get("completed_ms"))
            completed = mb.now_ms()
            e = b["evidence"]
            if e["observation_time_ms"] != hour or not hour <= completed < hour + mb.STEP:
                raise ValueError("capture crossed hourly boundary")
            if b["decision"] != "WAIT" or b["context"] != mb.scope(symbol):
                raise ValueError("unexpected decision or scope")
            memory = b["financial_memory"]
            if previous and (b["evolution"]["previous_evidence_id"] != prior["evidence_id"]
                    or memory["previous_memory_evidence_id"] != prior["evidence_id"]
                    or memory["missing_hourly_observations"] != 0):
                raise ValueError("sequential memory lineage failed")
            store.get(b["artifact_id"], max_bytes=256 * 1024)
            store.get(e["raw_sha256"], max_bytes=mb.MAX_BYTES)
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
