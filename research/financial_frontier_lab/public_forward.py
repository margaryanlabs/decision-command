"""Review-safe summary of locally sealed prospective E1a plans for VETO.

This is NOT a publication action. The caller must manually approve and commit
the generated public-ledger JSON after inspecting data + scientific caveats.
"""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

from .engine import digest, read_bars
from .prospective import BAR_MS, _sealed

_ALLOWED = ("BTCUSDT", "ETHUSDT", "SOLUSDT")


def _scan(home: Path, subfolder: str, *, cap: int = 12) -> list[Path]:
    directory = home / subfolder
    if not directory.exists():
        return []
    if directory.is_symlink() or not directory.is_dir():
        raise ValueError("Invalid prospective research directory")
    files = sorted(directory.glob("*.json"))
    if len(files) > cap or any(
        file.is_symlink() or not file.is_file() or file.stat().st_size > 12_000
        for file in files
    ):
        raise ValueError("Prospective research publication size limit exceeded")
    return files


def public_forward_studies(home: Path) -> list[dict]:
    plans = _scan(home, "preregistrations")
    results = _scan(home, "prospective-results")
    known = {p.stem for p in plans}
    if any(p.stem not in known for p in results):
        raise ValueError("Orphan prospective outcome without preregistration")
    outcomes = {p.stem: p for p in results}
    exports = []
    for file in plans:
        plan = _sealed(file)
        source = home / "datasets" / (plan["trainingDataSha256"] + ".csv")
        if not source.is_file() or source.is_symlink() or source.stat().st_size > 6_000_000:
            raise ValueError("No verified original frozen training input")
        _, training_sha = read_bars(source)
        if training_sha != plan["trainingDataSha256"]:
            raise ValueError("Frozen prospective training source changed")
        item = {
            "planId": plan["planSha256"],
            "symbol": plan["symbol"],
            "trainingDataSha256": plan["trainingDataSha256"],
            "holdoutStartUtc": datetime.fromtimestamp(
                plan["holdoutStartOpenMs"] / 1000, timezone.utc).isoformat(),
            "holdoutBars": plan["holdoutObservationBars"],
            "status": "LOCALLY_PREREGISTERED_NOT_INDEPENDENTLY_TIMESTAMPED",
            "result": None,
            "externalTimestampAttested": False,
            "independentReplication": False,
            "productionAdmission": "BLOCKED",
        }
        if file.stem in outcomes:
            row = json.loads(outcomes[file.stem].read_text(encoding="utf-8"))
            if (not isinstance(row, dict) or
                    row.get("resultSha256") != digest({
                        k: v for k, v in row.items() if k != "resultSha256"
                    }) or row.get("planSha256") != plan["planSha256"] or
                    row.get("trainingDataSha256") != plan["trainingDataSha256"] or
                    row.get("holdoutStartOpenMs") != plan["holdoutStartOpenMs"] or
                    row.get("symbol") != plan["symbol"] or
                    row.get("observations") != plan["holdoutObservationBars"] or
                    row.get("status") !=
                        "PROSPECTIVE_SINGLE_HOLDOUT_EXPLORATORY_NOT_INDEPENDENTLY_REPLICATED" or
                    row.get("sourceAuthenticityVerified") is not False or
                    row.get("externalTimestampAttested") is not False or
                    row.get("independentReplication") is not False or
                    row.get("multipleTestingControlled") is not False or
                    row.get("scientificDiscoveries") != [] or
                    row.get("productionAdmission") != "BLOCKED"):
                raise ValueError("Scientific prospective result cannot be published")
            expected = plan["holdoutStartOpenMs"] + (plan["holdoutObservationBars"] + 1) * BAR_MS
            if (type(row.get("evaluatedAfterMs")) is not int or
                    row["evaluatedAfterMs"] < expected):
                raise ValueError("Future-only holdout was evaluated prematurely")
            digest_future = row.get("futureDataSha256")
            if (not isinstance(digest_future, str) or len(digest_future) != 64 or
                    any(c not in "0123456789abcdef" for c in digest_future)):
                raise ValueError("Missing frozen prospective raw data fingerprint")
            raw = home / "prospective-datasets" / (digest_future + ".csv")
            if raw.is_symlink() or not raw.is_file() or raw.stat().st_size > 6_000_000:
                raise ValueError("Missing raw original future holdout archive")
            future, sha = read_bars(raw, min_bars=2)
            if (sha != digest_future or
                    future[-1].open_ms !=
                        plan["holdoutStartOpenMs"] + plan["holdoutObservationBars"] * BAR_MS or
                    future[0].open_ms != plan["trainingLastOpenMs"] + BAR_MS):
                raise ValueError("Prospective raw future data no longer matches frozen plan")
            ci = row.get("descriptiveBlockBootstrap95Pct")
            values = [row.get("deltaExtendedMinusBaseline"), row.get("brierBaseline"),
                      row.get("brierExtended")]
            if (not isinstance(ci, list) or len(ci) != 2 or
                    any(type(v) not in (int, float) or not (-10 < v < 10) for v in ci + values) or
                    ci[0] > ci[1]):
                raise ValueError("Untrusted numerical prospective evidence")
            item["status"] = "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED"
            item["result"] = {
                "futureDataSha256": sha,
                "brierDelta": float(row["deltaExtendedMinusBaseline"]),
                "brierBaseline": float(row["brierBaseline"]),
                "brierExtended": float(row["brierExtended"]),
                "descriptiveCi": [float(ci[0]), float(ci[1])],
                "observations": row["observations"],
                "sourceAuthenticityVerified": False,
                "independentReplication": False,
                "productionAdmission": "BLOCKED",
            }
        exports.append(item)
    return exports
