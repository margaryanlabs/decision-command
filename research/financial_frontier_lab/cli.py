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
from datetime import datetime, timezone

from .agents import OptionalLLM, review
from .autonomy import CycleBudget, CycleLedger, run_cycle
from .dashboard import export_dashboard
from .l2_replay import audit_file
from .scientists import PanelBudget, review_cycle, save_review
from .missions import MissionBudget, execute_mission, prepare_manifest
from .literature import search_literature, save_literature
from .publication import publish_public_ledger
from .worker import WorkerBudget, run_worker
from .memory import save_memory
from .checkpoint import create_checkpoint, restore_checkpoint
from .evidence_audit import audit_evidence
from .replay_audit import replay_experiments
from .prospective import freeze_plan, evaluate_holdout
from .staged_preregistration import audit_staged_preregistrations, import_staged_preregistrations
from .future_market import collect_future_bars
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
    receipt = {
        "venue": "BINANCE_USDM", "symbol": symbol, "csv": path.name,
        "csv_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "acquired_at_utc": datetime.fromtimestamp(fetched_at_ms / 1000, tz=timezone.utc).isoformat(),
        "fetched_at_ms": fetched_at_ms,
        "source": url.split("?")[0],
        "data_kind": "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2",
    }
    receipt_path = path.with_suffix(".receipt.json")
    receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return {"status": "READ_ONLY_FETCH", "source": receipt["source"], "symbol": symbol,
            "bars": len(rows), "path": str(path), "csv_sha256": receipt["csv_sha256"],
            "fetched_at_ms": fetched_at_ms, "receipt": str(receipt_path),
            "warning": "OHLCV_PROXY_NOT_HISTORICAL_L2"}


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Margaryan Labs — Financial Frontier offline research laboratory")
    parser.add_argument("--home", type=Path, default=DEFAULT_HOME, help="Local-only database + artifacts path")
    commands = parser.add_subparsers(dest="cmd", required=True)
    commands.add_parser("init", help="Seed prior Project Zero E1 + E1a; no fabricated experiments")
    commands.add_parser("status", help="Show registry, hypothesis states and actually executed experiments")
    commands.add_parser("memory", help="Compute actual overlap-aware scientific continuity from saved missions; offline")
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
    dash = commands.add_parser("dashboard", help="Export premium read-only offline Research Command Center")
    dash.add_argument("--output", type=Path, default=Path("research/financial_frontier_lab/.local/research-command-center.html"))
    l2 = commands.add_parser("audit-l2", help="Offline historical USD-M L2 snapshot/diff JSONL sequence audit")
    l2.add_argument("--jsonl", type=Path, required=True)
    l2.add_argument("--symbol", choices=("BTCUSDT", "ETHUSDT", "SOLUSDT"), required=True)
    panel = commands.add_parser("scientist-panel", help="Optional paid multi-role AI scientific critique")
    panel.add_argument("--cycle-id", required=True)
    panel.add_argument("--model", required=True)
    panel.add_argument("--max-calls", type=int, choices=(1, 2, 3), default=3)
    panel.add_argument("--approve-paid-ai", action="store_true")
    manifest = commands.add_parser("prepare-mission", help="Build source-hash-checked mission from saved fetch receipts")
    manifest.add_argument("--symbols", nargs="+", choices=("BTCUSDT", "ETHUSDT", "SOLUSDT"), required=True)
    missions = commands.add_parser("mission", help="Run bounded research on 1-3 frozen instrument datasets; no external calls")
    missions.add_argument("--manifest", required=True, type=Path)
    missions.add_argument("--negative-controls", type=int, choices=(1, 2, 3, 4), default=2)
    bibliography = commands.add_parser("literature-search", help="Explicit Crossref bibliographic search; not scientific prior-art verification")
    bibliography.add_argument("--query", required=True)
    bibliography.add_argument("--rows", type=int, choices=(1, 2, 3, 4, 5), default=5)
    pub = commands.add_parser("publish-ledger", help="Explicit review-gated public JSON export; never deploys")
    pub.add_argument("--output", type=Path, default=Path("public/research/frontier-ledger-v1.json"))
    pub.add_argument("--approve-publication", action="store_true", help="I reviewed these scientific records for public release")
    worker = commands.add_parser("worker", help="One bounded research batch: 1-3 public market requests, zero paid AI/trades")
    worker.add_argument("--symbols", nargs="+", choices=("BTCUSDT", "ETHUSDT", "SOLUSDT"),
                        default=["BTCUSDT", "ETHUSDT", "SOLUSDT"])
    worker.add_argument("--allow-public-data-fetch", action="store_true",
                        help="Explicitly authorize up to 3 public read-only HTTP calls")
    create = commands.add_parser("checkpoint-create", help="Make a private verified archive for the next ephemeral research runner")
    create.add_argument("--archive", type=Path, required=True)
    restore = commands.add_parser("checkpoint-restore", help="Restore trusted verified archive into a NEW empty research home")
    restore.add_argument("--archive", type=Path, required=True)
    commands.add_parser("evidence-audit", help="Verify saved scientific ledger, missions, memory, worker and source replay coverage")
    replay = commands.add_parser("replay-e1a", help="Recompute recorded experiments from archived raw SHA256 files, research only")
    replay.add_argument("--experiment-id", default=None)
    replay.add_argument("--max-experiments", type=int, choices=(1, 2, 3), default=3)
    prospective = commands.add_parser("preregister-e1a", help="Freeze model, source and future holdout BEFORE bars exist; local timestamp only")
    prospective.add_argument("--symbol", required=True, choices=("BTCUSDT", "ETHUSDT", "SOLUSDT"))
    prospective.add_argument("--holdout-bars", type=int, choices=(96, 192), default=96)
    evaluate = commands.add_parser("evaluate-e1a-future", help="Single offline future holdout; no AI, trading or publish")
    evaluate.add_argument("--plan-id", required=True)
    evaluate.add_argument("--future-csv", required=True, type=Path)
    commands.add_parser("audit-real-preregistrations",
                        help="Verify 10-Oct-2026 BTC ETH SOL real public-data plans and source bytes, no network")
    commands.add_parser("import-real-preregistrations",
                        help="Import the 3 fixed future protocols and frozen raw train data to local scientific registry")
    future_fetch = commands.add_parser("collect-e1a-future",
        help="AFTER the fixed holdout closes, fetch precisely the registered public 15m candles")
    future_fetch.add_argument("--plan-id", required=True)
    future_fetch.add_argument("--allow-public-data-fetch", action="store_true")
    args = parser.parse_args(argv)
    if args.cmd == "collect-e1a-future":
        print(json.dumps(collect_future_bars(args.home,
            plan_id=args.plan_id,
            allow_public_network=args.allow_public_data_fetch), indent=2, sort_keys=True))
        return
    if args.cmd == "audit-real-preregistrations":
        print(json.dumps(audit_staged_preregistrations(), indent=2, sort_keys=True))
        return
    if args.cmd == "import-real-preregistrations":
        print(json.dumps(import_staged_preregistrations(args.home), indent=2, sort_keys=True))
        return
    if args.cmd == "preregister-e1a":
        print(json.dumps(freeze_plan(args.home, symbol=args.symbol,
            holdout_bars=args.holdout_bars), indent=2, sort_keys=True))
        return
    if args.cmd == "evaluate-e1a-future":
        print(json.dumps(evaluate_holdout(args.home, plan_id=args.plan_id,
            future_csv=args.future_csv), indent=2, sort_keys=True))
        return
    if args.cmd == "replay-e1a":
        print(json.dumps(replay_experiments(args.home,
              experiment_id=args.experiment_id,
              max_experiments=args.max_experiments), indent=2, sort_keys=True))
        return
    if args.cmd == "evidence-audit":
        print(json.dumps(audit_evidence(args.home), indent=2, ensure_ascii=False, sort_keys=True))
        return
    if args.cmd == "checkpoint-create":
        print(json.dumps(create_checkpoint(args.home, args.archive), indent=2, ensure_ascii=False, sort_keys=True))
        return
    if args.cmd == "checkpoint-restore":
        print(json.dumps(restore_checkpoint(args.archive, args.home), indent=2, ensure_ascii=False, sort_keys=True))
        return
    if args.cmd == "memory":
        print(json.dumps(save_memory(args.home), indent=2, ensure_ascii=False, sort_keys=True))
        return
    if args.cmd == "worker":
        outcome = run_worker(args.home, symbols=tuple(args.symbols),
                             allow_public_network=args.allow_public_data_fetch,
                             budget=WorkerBudget())
        print(json.dumps({
            "status": outcome["status"], "run_id": outcome["runId"],
            "mission_id": outcome["missionId"],
            "data_sources": outcome["acquired"],
            "public_publication": outcome["publicPublication"],
            "production_admission": "BLOCKED",
        }, indent=2, ensure_ascii=False, sort_keys=True))
        return
    if args.cmd == "publish-ledger":
        output = publish_public_ledger(args.home, args.output, approve=args.approve_publication)
        print(json.dumps(output, indent=2, ensure_ascii=False, sort_keys=True))
        return
    registry = Registry(args.home / "registry.sqlite3")
    try:
        registry.seed()
        if args.cmd == "init":
            output = {"status": "INITIALIZED_RESEARCH_ONLY", "registry": str(args.home / "registry.sqlite3"), **registry.summary()}
        elif args.cmd == "status":
            output = {**registry.summary(), "autonomous_cycle_status": CycleLedger(registry.con).status()}
        elif args.cmd == "cycles":
            output = CycleLedger(registry.con).status()
        elif args.cmd == "dashboard":
            output = export_dashboard(args.home, args.output)
        elif args.cmd == "audit-l2":
            audited = audit_file(args.jsonl, symbol=args.symbol)
            folder = args.home / "l2-audits"
            folder.mkdir(parents=True, exist_ok=True)
            target = folder / (audited["report_sha256"] + ".json")
            encoded = json.dumps(audited, indent=2, ensure_ascii=False, sort_keys=True) + "\n"
            if target.exists() and target.read_text(encoding="utf-8") != encoded:
                raise ValueError("Immutable scientific audit does not match existing artifact")
            if not target.exists():
                target.write_text(encoded, encoding="utf-8")
            output = {"status": "LOCAL_SEQUENCE_AUDITED_NOT_PREDICTIVE_VALIDATION",
                      "artifact": str(target), "sha256": audited["report_sha256"],
                      "production_admission": "BLOCKED"}
        elif args.cmd == "scientist-panel":
            cycle = CycleLedger(registry.con).load(args.cycle_id)
            if cycle is None:
                raise ValueError("Unknown recorded scientific cycle ID")
            reviewed = review_cycle(cycle, model=args.model, approved=args.approve_paid_ai,
                                    budget=PanelBudget(max_calls=args.max_calls))
            from uuid import uuid4
            out = args.home / "agent-reviews" / (args.cycle_id + "_" + uuid4().hex + ".json")
            save_review(out, reviewed)
            output = {"status": "UNVERIFIED_AI_RESEARCH_DISCUSSION", "artifact": str(out),
                      "responses": len(reviewed["results"]), "production_admission": "BLOCKED"}
        elif args.cmd == "literature-search":
            data = search_literature(args.query, rows=args.rows)
            artifact = save_literature(args.home, data)
            output = {"status": "BIBLIOGRAPHIC_CANDIDATES_NOT_PRIOR_ART_VERIFICATION",
                      "source": data["source"],
                      "artifact": str(artifact),
                      "references": data["returned_candidates"],
                      "novelty_verified": False}
        elif args.cmd == "prepare-mission":
            output = prepare_manifest(args.home, symbols=tuple(args.symbols))
        elif args.cmd == "mission":
            result = execute_mission(args.manifest, home=args.home,
                                     budget=MissionBudget(negative_controls_per_dataset=args.negative_controls))
            output = {
                "mission_id": result["mission_id"],
                "status": result["status"],
                "idempotent_replay": result["idempotent_replay"],
                "asset_results": result["runs"],
                "cross_asset_assessment": result["cross_asset_diagnostics"],
                "output": str(args.home / "missions" / (result["mission_id"] + ".json")),
                "confirmed_discoveries": 0, "production_admission": "BLOCKED",
            }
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
