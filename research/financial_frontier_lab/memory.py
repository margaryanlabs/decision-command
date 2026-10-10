"""Scientific continuity between bounded missions, not a predictive strategy.

Offline, data-derived, content-addressed research memory for documented E1a
experiments. Detects heavy time-window reuse and null / inconsistent effects;
never treats repeated overlapping market observations as independent replication.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import json
import math
from pathlib import Path

from .engine import digest

VERSION = "financial-frontier-scientific-memory-v0.7"
MARKET_BAR_MS = 900_000
ALLOWED = frozenset({"BTCUSDT", "ETHUSDT", "SOLUSDT"})
MAX_MISSIONS = 50


def _read_missions(home: Path) -> list[dict]:
    folder = home / "missions"
    if not folder.exists():
        return []
    if folder.is_symlink() or not folder.is_dir():
        raise ValueError("Invalid scientific missions directory")
    paths = sorted(folder.glob("*.json"))
    if len(paths) > MAX_MISSIONS:
        raise ValueError("Scientific memory limit reached; archive and review before continuing")
    result = []
    ids = set()
    for path in paths:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 350_000:
            raise ValueError("Unsafe scientific mission artifact")
        mission = json.loads(path.read_text(encoding="utf-8"))
        ref = mission.get("mission_id")
        if (not isinstance(ref, str) or path.stem != ref or
                mission.get("payload_sha256") != digest({
                    k: v for k, v in mission.items() if k != "payload_sha256"
                }) or
                mission.get("status") != "OFFLINE_EXPLORATORY_EVALUATED" or
                mission.get("production_gate") != "BLOCKED" or
                mission.get("trading_authority") is not False or
                mission.get("cross_asset_diagnostics", {}).get("scientific_discoveries") != []):
            raise ValueError("Untrusted scientific mission cannot enter research memory")
        if ref in ids:
            raise ValueError("Duplicate scientific mission identifier")
        ids.add(ref)
        rows = mission.get("runs")
        if not isinstance(rows, list) or not 1 <= len(rows) <= 3:
            raise ValueError("Invalid mission run count")
        seen = set()
        for row in rows:
            symbol = row.get("symbol")
            if symbol not in ALLOWED or symbol in seen:
                raise ValueError("Unexpected or duplicate instrument")
            seen.add(symbol)
            start, end, bars = row.get("first_open_ms"), row.get("last_open_ms"), row.get("closed_bars")
            if (type(start) is not int or type(end) is not int or type(bars) is not int or
                    start < 0 or end < start or start % MARKET_BAR_MS or end % MARKET_BAR_MS or
                    bars < 250 or bars > 1000 or end - start != (bars - 1) * MARKET_BAR_MS):
                raise ValueError("Invalid contiguous 15m market observation window")
            if not isinstance(row.get("data_sha256"), str) or len(row["data_sha256"]) != 64 or any(
                ch not in "0123456789abcdef" for ch in row["data_sha256"]
            ):
                raise ValueError("Invalid historical source fingerprint")
            value = row.get("brier_delta")
            ci = row.get("descriptive_ci")
            if (type(value) not in (int, float) or not math.isfinite(value) or
                    not isinstance(ci, list) or len(ci) != 2 or
                    any(type(v) not in (int, float) or not math.isfinite(v) for v in ci) or
                    ci[0] > ci[1] or
                    row.get("approval") != "RESEARCH_ONLY_NOT_FOR_VETO"):
                raise ValueError("Invalid nonconfirmatory E1a scientific evidence")
        result.append(mission)
    return result


def _overlap_bars(start: int, end: int, windows: list[tuple[int, int]]) -> int:
    """Unique bar count overlapped by any previous interval (not pairwise sum)."""
    clipped = []
    for lo, hi in windows:
        first, last = max(lo, start), min(hi, end)
        if first <= last:
            clipped.append((first, last))
    if not clipped:
        return 0
    clipped.sort()
    merged = []
    for lo, hi in clipped:
        if merged and lo <= merged[-1][1] + MARKET_BAR_MS:
            merged[-1] = (merged[-1][0], max(hi, merged[-1][1]))
        else:
            merged.append((lo, hi))
    return sum((hi - lo) // MARKET_BAR_MS + 1 for lo, hi in merged)


def _union_count(windows: list[tuple[int, int]]) -> int:
    if not windows:
        return 0
    start = min(x[0] for x in windows)
    stop = max(x[1] for x in windows)
    # Count union using the exact interval overlap algorithm.
    total = 0
    prior = []
    for lo, hi in sorted(windows):
        bars = (hi - lo) // MARKET_BAR_MS + 1
        total += bars - _overlap_bars(lo, hi, prior)
        prior.append((lo, hi))
    if total < 0 or total > (stop - start) // MARKET_BAR_MS + 1:
        raise ValueError("Invalid research time-window coverage calculation")
    return total


def compute_memory(home: Path) -> dict:
    missions = _read_missions(home)
    groups: dict[str, list[dict]] = defaultdict(list)
    for mission in missions:
        for row in mission["runs"]:
            groups[row["symbol"]].append({
                "mission_id": mission["mission_id"], "sha": row["data_sha256"],
                "first": row["first_open_ms"], "last": row["last_open_ms"],
                "bars": row["closed_bars"], "delta": row["brier_delta"],
                "ci": row["descriptive_ci"],
            })

    assets = []
    high_overlap = 0
    intervals_cross_zero = 0
    intervals_without_zero = 0
    zero_fresh_retests = 0
    missing_independent_holdouts = True
    for symbol in sorted(groups):
        windows = []
        entries = sorted(groups[symbol], key=lambda row: (row["last"], row["first"], row["mission_id"]))
        observations = []
        sha_seen = set()
        for row in entries:
            duplicated_bars = _overlap_bars(row["first"], row["last"], windows)
            fresh = row["bars"] - duplicated_bars
            if not 0 <= fresh <= row["bars"]:
                raise ValueError("Corrupt unique market-window count")
            overlap = round(duplicated_bars / row["bars"], 6)
            if duplicated_bars / row["bars"] >= .8:
                high_overlap += 1
            if fresh == 0:
                zero_fresh_retests += 1
            ci_includes_zero = row["ci"][0] <= 0 <= row["ci"][1]
            intervals_cross_zero += int(ci_includes_zero)
            intervals_without_zero += int(not ci_includes_zero)
            observations.append({
                "missionId": row["mission_id"],
                "dataSha256": row["sha"],
                "firstOpenMs": row["first"], "lastOpenMs": row["last"],
                "closedBars": row["bars"],
                "newBarsRelativeToPriorMissions": fresh,
                "overlapFraction": overlap,
                "exactRepeatedDataset": row["sha"] in sha_seen,
                "brierDelta": float(row["delta"]),
                "descriptiveCiIncludesZero": ci_includes_zero,
                "evidenceStatus": "EXPLORATORY_NOT_INDEPENDENT_REPLICATION",
            })
            windows.append((row["first"], row["last"]))
            sha_seen.add(row["sha"])
        deltas = [o["brierDelta"] for o in observations]
        conflicting = any(x < 0 for x in deltas) and any(x > 0 for x in deltas)
        assets.append({
            "symbol": symbol,
            "missionCount": len(observations),
            "totalObservedBars": sum(row["bars"] for row in entries),
            "uniqueTimeBars": _union_count(windows),
            "firstOpenMs": min(row["first"] for row in entries),
            "lastOpenMs": max(row["last"] for row in entries),
            "mixedDeltaSigns": conflicting,
            "latestBrierDelta": deltas[-1],
            "latestOverlapFraction": observations[-1]["overlapFraction"],
            "observations": observations,
        })

    followups = [{
        "id": "FF-MEMORY-L2",
        "questionEn": "Obtain licensed sequence-complete historical L2 data before evaluating the E1 direct depth hypothesis.",
        "questionRu": "Получить разрешённый полный исторический L2 для прямой проверки гипотезы E1.",
        "status": "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL",
    }]
    if high_overlap or zero_fresh_retests:
        followups.append({
            "id": "FF-MEMORY-OVERLAP",
            "questionEn": "Freeze a non-overlapping prospective period before making any replication claim.",
            "questionRu": "Зафиксировать новый непересекающийся период до любых заявлений о воспроизводимости.",
            "status": "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL",
        })
    if intervals_cross_zero:
        followups.append({
            "id": "FF-MEMORY-INCONCLUSIVE",
            "questionEn": "Retest the volatility baseline versus taker flow on an untouched external holdout with error-rate control.",
            "questionRu": "Проверить такер-поток против базовой волатильности на независимом периоде с контролем множественных проверок.",
            "status": "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL",
        })
    if any(row["mixedDeltaSigns"] for row in assets):
        followups.append({
            "id": "FF-MEMORY-REGIME",
            "questionEn": "Examine sign reversals across nonoverlapping regimes without data-driven threshold selection.",
            "questionRu": "Изучить смену знака эффекта между непересекающимися режимами без подгонки порогов.",
            "status": "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL",
        })

    output = {
        "schemaVersion": VERSION,
        "researchAuthority": "RESEARCH_ONLY",
        "productionAdmission": "BLOCKED",
        "scientificDiscoveries": [],
        "independentReplication": False,
        "hasNewScientificLaws": False,
        "noMissionEvidence": len(missions) == 0,
        "includedMissionIds": sorted(m["mission_id"] for m in missions),
        "includedMissionHashes": sorted(m["payload_sha256"] for m in missions),
        "assetMemory": assets,
        "qualityFlags": {
            "highOverlapObservations": high_overlap,
            "fullyOverlappingRetests": zero_fresh_retests,
            "descriptiveIntervalsIncludingZero": intervals_cross_zero,
            "descriptiveIntervalsExcludingZero": intervals_without_zero,
            "multipleTestingControlled": False,
            "sourceVenueIndependence": False,
            "directHistoricalL2Validated": False,
        },
        "nextResearchQuestions": followups,
        "interpretation": (
            "Comparisons of reused bar windows are exploratory. Overlapping "
            "samples, correlated assets and repeated hypothesis selection cannot "
            "establish independent replication, causality or profitable trading."
        ),
    }
    output["memorySha256"] = digest(output)
    return output


def save_memory(home: Path) -> dict:
    memory = compute_memory(home)
    folder = home / "scientific-memory"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / (memory["memorySha256"] + ".json")
    if target.exists():
        if json.loads(target.read_text(encoding="utf-8")) != memory:
            raise ValueError("Scientific memory content-address conflict")
        is_new = False
    else:
        with target.open("x", encoding="utf-8") as f:
            json.dump(memory, f, indent=2, ensure_ascii=False, sort_keys=True)
            f.write("\n")
        is_new = True
    return {
        "status": "OFFLINE_MEMORY_RECOMPUTED_NOT_REPLICATED",
        "memorySha256": memory["memorySha256"],
        "contentAddressedArchive": str(target),
        "newArchive": is_new,
        "missionsExamined": len(memory["includedMissionIds"]),
        "assetsExamined": len(memory["assetMemory"]),
        "independentReplication": False,
        "productionAdmission": "BLOCKED",
    }
