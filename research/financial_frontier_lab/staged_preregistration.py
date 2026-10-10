"""Auditable real public-market preregistrations staged in PRIVATE GitHub.

These are E1a forward-test protocols based on observed public 15m bars, NOT
trades, financial advice, proof of market alpha or independent attestation.
GitHub's server-observed commit date provides a review trail; the included
local 'frozenAtMs' is NOT a trusted independent time attestation.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path

from . import engine
from .engine import PROTOCOL, digest, read_bars
from .prospective import BAR_MS, DAY_MS, _sealed

SEED_ROOT = Path(__file__).resolve().parent / "preregistered" / "2026-10-10"
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
MANIFEST_STATUS = "REAL_BINANCE_DATA_FUTURE_PROSPECTIVE_PLANS_NO_RESULTS"


def audit_staged_preregistrations(root: Path = SEED_ROOT) -> dict:
    """Recompute hashes from the ACTUAL captured Binance CSV/receipt/plan.

    Reject any changed engine implementation, revised hypothesis, missing or
    unclosed training candles, mismatched receipt, or prospective label source.
    No network, no writes, no use of future bars or spending.
    """
    if not root.is_dir() or root.is_symlink():
        raise ValueError("Private scientific preregistration directory missing")
    manifest_file = root / "MANIFEST.json"
    if not manifest_file.is_file() or manifest_file.is_symlink():
        raise ValueError("Missing immutable research commitments manifest")
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    if not isinstance(manifest, dict) or manifest.get("status") != MANIFEST_STATUS:
        raise ValueError("Unexpected scientific preregistration status")
    if (manifest.get("researchOnly") is not True or
            manifest.get("productionAdmission") != "BLOCKED" or
            manifest.get("independentReplication") is not False or
            manifest.get("externalTimestampAttested") is not False or
            manifest.get("verifiedDiscoveries") != 0):
        raise ValueError("Preregistration cannot claim real-money/scientific authority")
    actual_engine = hashlib.sha256(Path(engine.__file__).read_bytes()).hexdigest()
    if (manifest.get("engineSha256") != actual_engine or
            manifest.get("protocolSha256") != digest(PROTOCOL)):
        raise ValueError("Research model or frozen statistical protocol changed")
    studies = manifest.get("studies")
    if not isinstance(studies, list) or len(studies) != len(SYMBOLS):
        raise ValueError("Missing any of three frozen public-market studies")
    if [row.get("symbol") for row in studies] != list(SYMBOLS):
        raise ValueError("Reordered or unapproved market study")
    outputs = []
    for row in studies:
        symbol = row["symbol"]
        folder = root / symbol
        if folder.is_symlink() or not folder.is_dir():
            raise ValueError("Unsafe public-market study folder")
        plan_id = row.get("planSha256")
        if not isinstance(plan_id, str) or len(plan_id) != 64:
            raise ValueError("Missing SHA256-locked preregistration")
        plan = _sealed(folder / (plan_id + ".json"))
        dataset_sha = plan["trainingDataSha256"]
        data_file = folder / (dataset_sha + ".csv")
        receipt_path = folder / "receipt.json"
        if (data_file.is_symlink() or not data_file.is_file() or
                receipt_path.is_symlink() or not receipt_path.is_file()):
            raise ValueError("Missing original read-only market sample or source receipt")
        if data_file.stat().st_size > 6_000_000 or receipt_path.stat().st_size > 12_000:
            raise ValueError("Unexpected raw research data size")
        bars, raw_sha = read_bars(data_file)
        receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
        if (raw_sha != dataset_sha or raw_sha != row.get("dataSha256") or
                len(bars) != row.get("trainingBars") or
                not 900 <= len(bars) <= 1000 or
                bars[-1].open_ms != plan["trainingLastOpenMs"] or
                len(bars) != plan["trainingClosedBars"]):
            raise ValueError("Original train sample is inconsistent with SHA256 plan")
        last_close = bars[-1].open_ms + BAR_MS
        if (receipt.get("venue") != "BINANCE_USDM" or
                receipt.get("symbol") != symbol or
                receipt.get("source") != "https://fapi.binance.com/fapi/v1/klines" or
                receipt.get("retrieval_method") != "CONNECTED_BINANCE_READ_ONLY_MARKET_API" or
                receipt.get("data_kind") !=
                    "PUBLIC_USDM_15M_CLOSED_KLINES_NOT_HISTORICAL_L2" or
                receipt.get("csv_sha256") != dataset_sha or
                receipt.get("last_open_ms") != bars[-1].open_ms or
                receipt.get("first_open_ms") != bars[0].open_ms):
            raise ValueError("Public-market connector source receipt inconsistency")
        fetched = receipt.get("fetched_at_ms")
        frozen = plan["frozenAtMs"]
        if (type(fetched) is not int or
                not last_close <= fetched <= frozen + 60_000 or
                frozen - last_close >= 2 * 60 * 60_000 or
                plan["holdoutStartOpenMs"] < frozen + DAY_MS):
            raise ValueError("Source freshness or precommitment horizon invalid")
        holdout_start = datetime.fromtimestamp(
            plan["holdoutStartOpenMs"] / 1000, timezone.utc).isoformat(timespec="milliseconds")
        if (row.get("holdoutStartUtc") != holdout_start.replace("+00:00", "Z") or
                row.get("frozenAtUtc") != datetime.fromtimestamp(
                    frozen / 1000, timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")):
            raise ValueError("Frozen prospective metadata was revised")
        if plan["symbol"] != symbol or plan["holdoutObservationBars"] != 96:
            raise ValueError("Changed symbol or prospective research horizon")
        outputs.append({
            "symbol": symbol,
            "planSha256": plan_id,
            "trainingDataSha256": dataset_sha,
            "trainingBars": len(bars),
            "frozenAtUtc": row["frozenAtUtc"],
            "holdoutStartUtc": holdout_start,
            "firstEligibleResultUtc": datetime.fromtimestamp(
                (plan["holdoutStartOpenMs"] + 97 * BAR_MS) / 1000, timezone.utc).isoformat(),
            "status": "GITHUB_COMMITTED_PLAN_NO_FUTURE_RESULTS",
            "externalTimestampAttested": False,
            "productionAdmission": "BLOCKED",
        })
    return {
        "status": "THREE_GITHUB_STAGED_REAL_MARKET_PLANS_VERIFIED_LOCALLY",
        "scientificDiscoveries": 0,
        "independentReplication": False,
        "productionAdmission": "BLOCKED",
        "plans": outputs,
    }


def import_staged_preregistrations(home: Path, root: Path = SEED_ROOT) -> dict:
    """Make verified source and plans available to future offline evaluation.

    No future results are generated or inferred. Will NEVER overwrite an
    existing local plan or historical dataset with different bytes.
    """
    result = audit_staged_preregistrations(root)
    if home.is_symlink():
        raise ValueError("Research home may not be a symlink")
    home.mkdir(parents=True, exist_ok=True)
    for subfolder in ("preregistrations", "datasets"):
        target_dir = home / subfolder
        if target_dir.is_symlink():
            raise ValueError("Untrusted private research archive destination")
        target_dir.mkdir(exist_ok=True)
    created = 0
    for entry in result["plans"]:
        origin = root / entry["symbol"]
        for source, destination in (
            (origin / (entry["planSha256"] + ".json"),
             home / "preregistrations" / (entry["planSha256"] + ".json")),
            (origin / (entry["trainingDataSha256"] + ".csv"),
             home / "datasets" / (entry["trainingDataSha256"] + ".csv")),
        ):
            data = source.read_bytes()
            if destination.is_symlink():
                raise ValueError("Symlink at destination research evidence path")
            if destination.exists():
                if destination.read_bytes() != data:
                    raise ValueError("Conflicting preexisting scientific research evidence")
            else:
                with destination.open("xb") as output:
                    output.write(data)
                created += 1
    return {
        "status": "THREE_REAL_PLANS_IMPORTED_RESEARCH_ONLY",
        "plans": len(result["plans"]),
        "newPrivateFiles": created,
        "futureResultsCreated": 0,
        "productionAdmission": "BLOCKED",
    }
