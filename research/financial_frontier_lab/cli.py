"""Research Lab CLI. Read-only public market ingest, local-only experiments/registry."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

from .agents import OptionalLLM, review
from .autonomy import CycleBudget, CycleLedger, run_cycle
from .engine import Bar, Registry, read_bars, run_e1a

DEFAULT_HOME = Path("research/financial_frontier_lab/.local")


def fetch_binance(path: Path, *, symbol: str, limit: int = 1000) -> dict:
    """No API key; closed UTC Binance futures 15-minute klines only.

    Real market observations are NOT historical sequence-complete order-book L2.
    """
    if symbol not in ("BTCUSDT", "ETHUSDT", "SOLUSDT") or not 300 <= limit <= 1000:
        raise ValueError("Allowed symbols BTCUSDT/ETHUSDT/SOLUSDT; limit 300..1000")
    # Source deliberately fixed; no arbitrary URL/host for safer access.
    url = f"https://fapi.binance.com/fapi/v1/klines?symbol={symbol}&interval=15m&limit={limit}"
    req = urllib.request.Request(url, headers={"User-Agent": "MargaryanLabs-FinancialFrontier-Research/0.1"})
    fetched_at_ms = int(time.time() * 1000)
    with urllib.request.urlopen(req, timeout=25) as response:
        raw = json.loads(response.read(2_000_000))
    if not isinstance(raw, list):
        raise ValueError("Expected Binance array of klines")
    # Bars must have CLOSE timestamp <= fetch timestamp, else still forming.
    rows = [Bar(int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5]), float(r[9]))
            for r in raw if isinstance(r, list) and len(r) >= 11 and int(r[6]) < fetched_at_ms]
    if len(rows) < 250:
        raise ValueError("Insufficient historical closed bars received")
    path.parent.mkdir(parents=True, exist_ok=True)
    # Avoid saving incomplete or invalid feeds; validate into temporary file.
    temp = path.with_suffix(".tmp")
    try:
        with temp.open("w", encoding="utf-8", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(Bar.__dataclass_fields__)
            for row in rows:
                writer.writerow([getattr(row, field) for field in Bar.__dataclass_fields__])
        read_bars(temp)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)
    return {"status": "READ_ONLY_FETCH", "source": url.split("?")[0], "symbol": symbol, "bars": len(rows), "path": str(path), "csv_sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "fetched_at_ms": fetched_at_ms, "warning": "OHLCV_PROXY_NOT_HISTORICAL_L2"}


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Margaryan Labs — Financial Frontier offline research laboratory")
    parser.add_argument("--home", type=Path, default=DEFAULT_HOME, help="Local-only database + artifacts path")
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("init", help="Seed prior Project Zero E1 + E1a; no fabricated experiments")
    commands.add_parser("status", help="Show registry, hypothesis states and actually executed experiments")
    fetch = commands.add_parser("fetch-binance", help="Fetch PUBLIC read-only closed Binance 15m kline CSV")
    fetch.add_argument("--symbol", choices=["BTCUSDT", "ETHUSDT", "SOLUSDT"], default="BTCUSDT")
    fetch.add_argument("--limit", type=int, default=1000)
    run = commands.add_parser("run-e1a", help="Offline fixed-protocol exploratory historical 15m taker-flow proxy")
    run.add_argument("--csv", type=Path, required=True)
    run.add_argument("--source", required=True, help="Dataset venue/instrument/time provenance label")
    run.add_argument("--ai", action="store_true", help="Opt-in OpenRouter text-only red-team; uses credits")
    run.add_argument("--model", default=os.environ.get("FF_LLM_MODEL", ""))
    cycle = commands.add_parser("cycle", help="One bounded autonomous OFFLINE E1a cycle with controls, red-team and proposal")
    cycle.add_argument("--csv", type=Path, required=True)
    cycle.add_argument("--source", required=True)
    cycle.add_argument("--negative-controls", type=int, default=4, choices=range(1, 7), metavar="1..6")
    commands.add_parser("cycles", help="Inspect actual cycles and proposed unverified questions")
    args = parser.parse_args(argv)
    registry = Registry(args.home / "registry.sqlite3")
    try:
        registry.seed()
        if args.cmd == "init":
            output = {"status": "INITIALIZED_RESEARCH_ONLY", "registry": str(args.home / "registry.sqlite3"), **registry.summary()}
        elif args.cmd == "status":
            output = {**registry.summary(), "autonomous_cycle_status": CycleLedger(registry.con).status()}
        elif args.cmd == "cycles":
            output = CycleLedger(registry.con).status()
        elif args.cmd == "fetch-binance":
            path = args.home / f"binance_futures_{args.symbol}_15m.csv"
            output = fetch_binance(path, symbol=args.symbol, limit=args.limit)
        elif args.cmd == "cycle":
            result = run_cycle(args.csv, source=args.source, home=args.home,
                               budget=CycleBudget(max_negative_controls=args.negative_controls))
            output = {
                "cycle_id": result["cycle_id"],
                "state": result["science_state"],
                "idempotent_replay": result["idempotent_replay"],
                "steps": result["steps_executed"],
                "report_file": str(args.home / "cycles" / (result["cycle_id"] + ".json")),
                "results": result["evidence"]["actual_results"],
                "next_question": result["proposed_next_question"]["question"],
                "novelty": result["proposed_next_question"]["novelty"],
                "discoveries": [],
                "deployment_gate": "BLOCKED",
            }
        else:
            bars, data_sha = read_bars(args.csv)
            report = run_e1a(bars, data_sha256=data_sha, source=args.source)
            critique = review(report)
            if args.ai:
                if not args.model:
                    raise ValueError("--ai requires --model or FF_LLM_MODEL")
                critique["optional_llm_proposals"] = OptionalLLM(args.model).propose(report)
            first_record = registry.record(report)
            out = args.home / "experiments" / f"{report['experiment_id']}.json"
            out.parent.mkdir(parents=True, exist_ok=True)
            # Content-addressed deterministic artifact. Changes on a second run are rejected by registry.
            out.write_text(json.dumps({"report": report, "scientific_review": critique}, indent=2, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
            output = {"status": report["status"], "created_new_experiment": first_record, "report": str(out), "experiment_id": report["experiment_id"], "metrics": report["results"], "gate": critique["deployment_gate"]}
    finally:
        registry.con.close()
    print(json.dumps(output, indent=2, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
