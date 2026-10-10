"""Bounded scheduled/manual worker for Project Zero. Research-only, no order placement.

This module is intentionally not a service, webhook, hosted API or live trading
engine. A trusted host starts one batch. Zero LLM calls and zero trade actions.
No automatic publication. GitHub Actions artifacts are ephemeral, not durable
institutional storage, and hosted runs are not active until enabled on main.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import time
from uuid import uuid4

from .engine import digest, read_bars
from .missions import MissionBudget, execute_mission, prepare_manifest
from .memory import save_memory
from .source_archive import freeze_source

VERSION = "financial-frontier-research-worker-v0.6"
SYMBOLS = frozenset(("BTCUSDT", "ETHUSDT", "SOLUSDT"))


@dataclass(frozen=True)
class WorkerBudget:
    max_assets: int = 3
    max_fetch_calls: int = 3
    max_llm_calls: int = 0
    max_trade_calls: int = 0
    max_wall_seconds: int = 420
    max_data_age_minutes: int = 120
    max_negative_controls: int = 2

    def check(self, symbols: tuple[str, ...]) -> None:
        if (type(self.max_assets) is not int or not 1 <= self.max_assets <= 3 or
            type(self.max_fetch_calls) is not int or not 1 <= self.max_fetch_calls <= 3 or
            type(self.max_wall_seconds) is not int or not 120 <= self.max_wall_seconds <= 540 or
            type(self.max_data_age_minutes) is not int or not 30 <= self.max_data_age_minutes <= 120 or
            type(self.max_negative_controls) is not int or not 1 <= self.max_negative_controls <= 4):
            raise ValueError("Invalid/uncapped scientific worker budget")
        if self.max_llm_calls != 0 or self.max_trade_calls != 0:
            raise ValueError("Scheduled worker may not spend on paid AI or execute trades")
        if (not isinstance(symbols, tuple) or not 1 <= len(symbols) <= self.max_assets or
            len(symbols) > self.max_fetch_calls or
            len(set(symbols)) != len(symbols) or any(symbol not in SYMBOLS for symbol in symbols)):
            raise ValueError("Invalid/duplicated symbol or request budget exceeded")


def _validated_acquisition(home: Path, *, symbol: str, now_ms: int, max_age_minutes: int, fetcher) -> dict:
    path = home / f"binance_futures_{symbol}_15m.csv"
    outcome = fetcher(path, symbol=symbol, limit=1000)
    if not isinstance(outcome, dict) or outcome.get("status") != "READ_ONLY_FETCH" or outcome.get("symbol") != symbol:
        raise ValueError("Missing or mismatched public market feed result")
    receipt_path = path.with_suffix(".receipt.json")
    if not receipt_path.is_file() or receipt_path.is_symlink():
        raise ValueError("No local acquisition receipt")
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    if (receipt.get("venue") != "BINANCE_USDM" or receipt.get("symbol") != symbol or
        receipt.get("csv") != path.name or receipt.get("source") != "https://fapi.binance.com/fapi/v1/klines" or
        receipt.get("data_kind") != "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2"):
        raise ValueError("Unsupported feed or provenance")
    acquired = receipt.get("fetched_at_ms")
    # The receipt is stamped DURING fetch, which normally finishes after the
    # run's initial clock sample. Accept bounded forward elapsed time, not an
    # unbounded/stale wall-clock; the candle must still be fully closed.
    if type(acquired) is not int or not -300_000 <= now_ms - acquired <= 300_000:
        raise ValueError("Acquisition timestamp outside trusted worker window")
    bars, checksum = read_bars(path)
    if len(bars) < 900 or receipt.get("csv_sha256") != checksum or outcome.get("csv_sha256") != checksum:
        raise ValueError("Insufficient observations or data checksum changed")
    close_ms = bars[-1].open_ms + 900_000
    if not close_ms <= acquired:
        raise ValueError("Incomplete future market candle in source")
    freshness = acquired - close_ms
    if freshness < 0:
        raise ValueError("Market data timestamp from future")
    if freshness > max_age_minutes * 60_000:
        raise ValueError("Stale market data: research run not allowed")
    return {
        "symbol": symbol, "dataSha256": checksum, "closedBars": len(bars),
        "lastCloseUtc": datetime.fromtimestamp(close_ms / 1000, tz=timezone.utc).isoformat(),
        "freshnessMinutes": round(freshness / 60_000, 1),
        "feedKind": "OHLCV_TAKER_PROXY_NOT_L2",
    }


def run_worker(
    home: Path, *,
    symbols: tuple[str, ...] = ("BTCUSDT", "ETHUSDT", "SOLUSDT"),
    allow_public_network: bool = False,
    fetcher=None,
    budget: WorkerBudget = WorkerBudget(),
    now_ms: int | None = None,
) -> dict:
    """Do one bounded market research attempt. Never publish or trade.

    On failure an immutable FAILED_CLOSED receipt is written with no evidence
    promotion. The exception is re-raised so CI cannot mark the run successful.
    A lock disallows overlapping runs on one local research home.
    """
    budget.check(symbols)
    if not allow_public_network:
        raise ValueError("Explicit public-data-fetch approval required")
    if fetcher is None:
        from .cli import fetch_binance
        fetcher = fetch_binance
    if not callable(fetcher):
        raise ValueError("Invalid read-only fetch adapter")
    home.mkdir(parents=True, exist_ok=True)
    lock = home / ".worker.lock"
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError as exc:
        raise ValueError("Existing research worker lock: concurrent run refused") from exc
    started = time.monotonic()
    created = datetime.now(timezone.utc).isoformat()
    actual_now_ms = now_ms if now_ms is not None else int(time.time() * 1000)
    attempt_id = uuid4().hex
    evidence = []
    stage = "INITIALIZE"
    status = "FAILED_CLOSED"
    mission_id = None
    memory_sha = None
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(attempt_id + "\n")
        try:
            for symbol in symbols:
                if time.monotonic() - started > budget.max_wall_seconds:
                    raise TimeoutError("Exceeded research wall-time budget")
                stage = "PUBLIC_MARKET_ACQUISITION"
                observed = _validated_acquisition(home, symbol=symbol,
                                    now_ms=actual_now_ms, max_age_minutes=budget.max_data_age_minutes, fetcher=fetcher)
                # Freeze raw bytes BEFORE next day's CSV filename is reused.
                # A source fingerprint without its raw bytes is not replayable.
                frozen = freeze_source(home, symbol, observed["dataSha256"])
                evidence.append({**observed, "rawFileArchived": frozen["rawFileArchived"]})
            if time.monotonic() - started > budget.max_wall_seconds:
                raise TimeoutError("Exceeded research wall-time budget")
            stage = "EXPERIMENTAL_MISSION"
            prepared = prepare_manifest(home, symbols=tuple(symbols))
            mission = execute_mission(
                Path(prepared["manifest"]), home=home,
                budget=MissionBudget(
                    maximum_datasets=budget.max_assets,
                    negative_controls_per_dataset=budget.max_negative_controls,
                    external_calls=0, llm_calls=0, trading_calls=0,
                ),
            )
            if (mission.get("production_gate") != "BLOCKED" or
                mission.get("cross_asset_diagnostics", {}).get("scientific_discoveries") != [] or
                mission.get("trading_authority") is not False):
                raise ValueError("Unsafe scientific mission result")
            if time.monotonic() - started > budget.max_wall_seconds:
                raise TimeoutError("Exceeded research wall-time budget after mission")
            stage = "SCIENTIFIC_MEMORY"
            memory_receipt = save_memory(home)
            memory_sha = memory_receipt["memorySha256"]
            mission_id = mission["mission_id"]
            status = "EXPLORATORY_COMPLETE_REVIEW_REQUIRED"
            stage = "ARCHIVE"
        except Exception as exc:
            error_class = type(exc).__name__
            raise
        finally:
            report = {
                "schema": VERSION, "runId": attempt_id,
                "status": status, "stage": stage,
                "startedAtUtc": created, "finishedAtUtc": datetime.now(timezone.utc).isoformat(),
                "budget": asdict(budget),
                "assetsRequested": list(symbols),
                "acquired": evidence,
                "missionId": mission_id,
                "scientificMemorySha256": memory_sha,
                "researchAuthority": "RESEARCH_ONLY",
                "tradingAuthority": "BLOCKED",
                "scientificDiscoveries": [],
                "publicPublication": "MANUAL_APPROVAL_REQUIRED_NOT_PERFORMED",
                "callsUsed": {"http": len(evidence) + (1 if stage == "PUBLIC_MARKET_ACQUISITION" else 0),
                              "llm": 0, "trade": 0},
                "errorClass": error_class if status == "FAILED_CLOSED" else None,
            }
            report["sha256"] = digest(report)
            dest = home / "worker-runs"
            dest.mkdir(parents=True, exist_ok=True)
            target = dest / f"{attempt_id}.json"
            with target.open("x", encoding="utf-8") as file:
                file.write(json.dumps(report, indent=2, ensure_ascii=False, sort_keys=True) + "\n")
        return report
    finally:
        # If terminated abruptly a lock remains; a reviewer must clear it.
        lock.unlink(missing_ok=True)
