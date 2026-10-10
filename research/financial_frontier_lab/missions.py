"""Project Zero v0.4 — bounded, reproducible, multi-asset scientific mission runner.

One user-invoked run may execute up to three ALLOWLISTED E1a experiments from
previously archived, source-labeled, CLOSED Binance USD-M 15-minute bars.
No external calls, execution authority, model code generation, funding or
declaration of scientific discovery. It is not an independent replication.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import json
import os
from pathlib import Path

from .autonomy import CycleBudget, run_cycle
from .engine import PROTOCOL, digest, read_bars

VERSION = "financial-frontier-scientific-mission-v0.4"
ALLOWED_SYMBOLS = frozenset({"BTCUSDT", "ETHUSDT", "SOLUSDT"})
VENUE = "BINANCE_USDM"
REQUIRED_FIELDS = frozenset({"venue", "symbol", "csv", "acquired_at_utc"})


@dataclass(frozen=True)
class MissionBudget:
    maximum_datasets: int = 3
    negative_controls_per_dataset: int = 2
    external_calls: int = 0
    llm_calls: int = 0
    trading_calls: int = 0

    def validate(self) -> None:
        if type(self.maximum_datasets) is not int or not 1 <= self.maximum_datasets <= 3:
            raise ValueError("Dataset budget must be 1..3")
        if type(self.negative_controls_per_dataset) is not int or not 1 <= self.negative_controls_per_dataset <= 4:
            raise ValueError("Negative-control budget must be 1..4")
        if self.external_calls != 0 or self.llm_calls != 0 or self.trading_calls != 0:
            raise ValueError("Mission does not authorize network, paid AI, or trading actions")


def _load_manifest(path: Path, budget: MissionBudget) -> list[dict]:
    budget.validate()
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or set(data) != {"datasets"}:
        raise ValueError("Manifest must contain only the datasets list")
    datasets = data["datasets"]
    if not isinstance(datasets, list) or not 1 <= len(datasets) <= budget.maximum_datasets:
        raise ValueError("Manifest exceeds dataset budget")
    symbols = set()
    base = path.parent.resolve()
    parsed = []
    for entry in datasets:
        if not isinstance(entry, dict) or set(entry) != REQUIRED_FIELDS:
            raise ValueError("Each dataset requires venue, symbol, csv and acquired_at_utc only")
        venue, symbol, relative = entry["venue"], entry["symbol"], entry["csv"]
        if venue != VENUE or symbol not in ALLOWED_SYMBOLS or symbol in symbols:
            raise ValueError("Non-allowlisted venue/symbol or duplicate instrument")
        symbols.add(symbol)
        if not isinstance(relative, str) or not relative or Path(relative).is_absolute():
            raise ValueError("CSV must use a relative path")
        absolute = (base / relative).resolve()
        if not absolute.is_relative_to(base) or not absolute.is_file():
            raise ValueError("Dataset missing or escapes manifest directory")
        try:
            acquired = datetime.fromisoformat(entry["acquired_at_utc"].replace("Z", "+00:00"))
        except (TypeError, ValueError, AttributeError) as exc:
            raise ValueError("Invalid acquisition timestamp") from exc
        if acquired.tzinfo is None:
            raise ValueError("UTC timezone is mandatory")
        acquired_ms = int(acquired.astimezone(timezone.utc).timestamp() * 1000)
        bars, checksum = read_bars(absolute)
        if bars[-1].open_ms + 900_000 > acquired_ms:
            raise ValueError("Latest candle was not closed at declared acquisition time")
        parsed.append({
            "venue": venue, "symbol": symbol, "csv": absolute,
            "csv_label": relative, "source": venue + ":" + symbol + ":CLOSED_15M_BARS",
            "acquired_at_utc": acquired.astimezone(timezone.utc).isoformat(),
            "data_sha256": checksum,
            "closed_bars": len(bars),
            "first_open_ms": bars[0].open_ms, "last_open_ms": bars[-1].open_ms,
        })
    return sorted(parsed, key=lambda row: row["symbol"])


def _interpret(rows: list[dict]) -> dict:
    deltas = [r["brier_delta"] for r in rows]
    ci_contains_zero = [r["ci_includes_zero"] for r in rows]
    return {
        "number_of_instruments": len(rows),
        "same_venue": True,
        "shared_market_factors_may_correlate_assets": True,
        "all_deltas_negative": all(x < 0 for x in deltas),
        "all_deltas_positive": all(x > 0 for x in deltas),
        "all_descriptive_intervals_exclude_zero": all(not x for x in ci_contains_zero),
        "notional_average_delta": sum(deltas) / len(deltas),
        "scientific_classification": "MULTI_ASSET_EXPLORATORY_ONLY",
        "not_confirmatory_reason": (
            "Assets share a venue and correlated risk factors; already-studied data, "
            "descriptive block-bootstrap intervals and no fresh external holdout. "
            "Neither independent replication nor familywise error control is established."
        ),
        "scientific_discoveries": [],
        "veto_production_admission": "BLOCKED",
    }


def execute_mission(manifest_path: Path, *, home: Path,
                    budget: MissionBudget = MissionBudget()) -> dict:
    """One bounded mission, immutable by content identity; no loop or scheduler."""
    specs = _load_manifest(manifest_path, budget)
    identity = {
        "version": VERSION,
        "protocol": PROTOCOL,
        "budget": asdict(budget),
        "datasets": [{
            "venue": spec["venue"], "symbol": spec["symbol"],
            "data_sha256": spec["data_sha256"],
            "acquired_at_utc": spec["acquired_at_utc"],
            "source": spec["source"],
        } for spec in specs],
    }
    mission_id = digest(identity)
    path = home / "missions" / (mission_id + ".json")
    if path.exists():
        existing = json.loads(path.read_text(encoding="utf-8"))
        if existing.get("mission_id") != mission_id or existing.get("identity") != identity:
            raise ValueError("Mission artifact identity conflict")
        if existing.get("payload_sha256") != digest({k: v for k, v in existing.items() if k != "payload_sha256"}):
            raise ValueError("Stored mission evidence was modified")
        return {**existing, "idempotent_replay": True}
    results = []
    for spec in specs:
        cycle = run_cycle(
            spec["csv"], source=spec["source"], home=home,
            budget=CycleBudget(max_negative_controls=budget.negative_controls_per_dataset),
        )
        ci = cycle["evidence"]["actual_results"]["descriptive_block_bootstrap_95pct"]
        results.append({
            "symbol": spec["symbol"], "source": spec["source"],
            "data_sha256": spec["data_sha256"],
            "acquired_at_utc": spec["acquired_at_utc"],
            "closed_bars": spec["closed_bars"],
            "first_open_ms": spec["first_open_ms"], "last_open_ms": spec["last_open_ms"],
            "cycle_id": cycle["cycle_id"],
            "cycle_state": cycle["science_state"],
            "brier_delta": cycle["evidence"]["actual_results"]["delta_extended_minus_baseline"],
            "descriptive_ci": ci,
            "ci_includes_zero": ci[0] <= 0 <= ci[1],
            "approval": "RESEARCH_ONLY_NOT_FOR_VETO",
        })
    result = {
        "mission_id": mission_id,
        "identity": identity,
        "status": "OFFLINE_EXPLORATORY_EVALUATED",
        "runs": results,
        "cross_asset_diagnostics": _interpret(results),
        "hypothesis_generated": {
            "question": (
                "Does any taker-flow incremental information persist on truly unseen "
                "external venues after controlling for shared risk factors and volatility regimes?"
            ),
            "status": "UNVERIFIED_NOT_APPROVED_FOR_EXECUTION",
            "requires": "Prospective preregistration, clean provider lineage, costs and separate OOS period",
        },
        "number_of_external_calls": 0, "number_of_llm_calls": 0,
        "trading_authority": False, "production_gate": "BLOCKED",
    }
    result["payload_sha256"] = digest(result)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    try:
        temporary.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")
        # No silent overwrite of concurrently created record.
        if path.exists():
            raise ValueError("Concurrent mission already recorded; inspect before retry")
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)
    return {**result, "idempotent_replay": False}


def prepare_manifest(home: Path, *, symbols: tuple[str, ...]) -> dict:
    """Build a reproducible mission manifest from explicit Binance fetch receipts.

    Does not fetch data or claim that upstream Binance archive completeness was proved.
    Refuses stale/mismatched receipts and unsupported instrument names.
    """
    from datetime import datetime
    if not isinstance(symbols, tuple) or not 1 <= len(symbols) <= 3:
        raise ValueError("Select 1..3 Binance USD-M instruments")
    if len(symbols) != len(set(symbols)) or any(s not in ALLOWED_SYMBOLS for s in symbols):
        raise ValueError("Invalid or duplicate instrument")
    datasets = []
    for symbol in sorted(symbols):
        basename = f"binance_futures_{symbol}_15m"
        csv_path = home / (basename + ".csv")
        receipt_path = home / (basename + ".receipt.json")
        if not receipt_path.is_file():
            raise ValueError(f"No local fetch receipt for {symbol}")
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        if (receipt.get("venue") != VENUE or receipt.get("symbol") != symbol or
                receipt.get("csv") != csv_path.name):
            raise ValueError("Source receipt mismatch")
        bars, checksum = read_bars(csv_path)
        if receipt.get("csv_sha256") != checksum:
            raise ValueError("Local market data differs from fetch receipt")
        acquired_at = receipt.get("acquired_at_utc")
        if not isinstance(acquired_at, str):
            raise ValueError("Missing acquisition time")
        acquired = datetime.fromisoformat(acquired_at.replace("Z", "+00:00"))
        if acquired.tzinfo is None or bars[-1].open_ms + 900_000 > acquired.timestamp() * 1000:
            raise ValueError("Acquisition receipt predates last closed bar")
        datasets.append({
            "venue": VENUE, "symbol": symbol, "csv": csv_path.name,
            "acquired_at_utc": acquired_at,
        })
    manifest = {"datasets": datasets}
    # Prepare only; the mission command performs full validation and execution.
    target = home / "mission-manifest.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return {"status": "MANIFEST_PREPARED_NOT_EXECUTED", "manifest": str(target),
            "instruments": list(sorted(symbols)), "paid_calls": 0, "trade_calls": 0}
