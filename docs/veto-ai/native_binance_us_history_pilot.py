"""Prepare the fixed offline Binance.US archive pilot for native_holdout."""
from __future__ import annotations

import argparse
from calendar import monthrange
from datetime import UTC, datetime
from decimal import Decimal, localcontext
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile

from veto_research import market_brief, native_holdout
from veto_research.market import canonical
from veto_research.objects import FilesystemObjects

STEP = 3_600_000
HERE = Path(__file__).resolve().parent
DESIGN_SHA = "7e1e2b414fc90faf1543a7b045faf5af10959fc8d7d6cfd48f463e9c620815a6"
SOURCE_MANIFEST_SHA = "dc000785e6d0b3694c3262ab4e1adc5dc2967a8136b2723d3ca74bf04580dcf0"
HEADER = ("open_time", "open", "high", "low", "close", "volume", "close_time", "quote_volume", "count",
          "taker_buy_base_volume", "taker_buy_quote_volume")
MARKET_STATES = {"observed": "OBSERVED", "stale": "HISTORICAL_STALE", "late": "UNAVAILABLE",
                 "missing": "NO_VERIFIED_OBSERVATION"}
PERCENT_TOLERANCE = "0.0000000001"
VALUE_TOLERANCE = "0.00000001"


def _write(path, obj):
    raw = canonical(obj) + b"\n"
    with path.open("xb") as output:
        output.write(raw)
    return hashlib.sha256(raw).hexdigest()


def _rows(root, source):
    month, symbol = source["month"], source["symbol"]
    name = f"{symbol}-1h-{month}"
    with (root / (name + ".zip")).open("rb") as handle:
        raw = handle.read(512 * 1024 + 1)
    if len(raw) > 512 * 1024 or hashlib.sha256(raw).hexdigest() != source["sha256"]:
        raise ValueError(f"ZIP checksum mismatch for {name}")
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        if len(entries) != 1 or entries[0].filename != name + ".csv" or entries[0].file_size > 2 * 1024 * 1024:
            raise ValueError(f"Unexpected archive contents for {name}")
        grid = list(csv.reader(io.StringIO(archive.read(entries[0]).decode("ascii")), strict=True))
    year, mon = map(int, month.split("-"))
    expected_count = 24 * monthrange(year, mon)[1]
    if (not grid or tuple(grid[0]) != HEADER or len(grid[1:]) != expected_count
            or source["row_count"] != expected_count):
        raise ValueError(f"Incomplete archive grid for {name}")
    start = int(datetime(year, mon, 1, tzinfo=UTC).timestamp()) * 1_000
    rows = []
    for index, row in enumerate(grid[1:]):
        if len(row) != len(HEADER) or any(not re.fullmatch("[0-9]{13}", row[i]) for i in (0, 6)):
            raise ValueError(f"Invalid archive row for {name}")
        opened, closed = int(row[0]), int(row[6])
        if opened != start + index * STEP or closed != opened + STEP - 1 or not row[8].isdigit():
            raise ValueError(f"Missing, duplicate or misaligned hours in {name}")
        # The archive lacks the unused final REST field. Add only that field
        # in the isolated replay projection. The ZIP stays content-pinned.
        rows.append([opened, *row[1:6], closed, row[7], int(row[8]), row[9], row[10], "0"])
    return rows


def _numeric_gold(window):
    prices = {row[6] + 1: Decimal(row[4]) for row in window}
    t = window[-1][6] + 1
    four_hour = t - t % (4 * STEP)
    prices_24 = window[-24:]
    with localcontext() as context:
        context.prec = 38

        def change(end, start):
            return (prices[end] - prices[start]) * 100 / prices[start]

        return {"close": prices[t], "return_1h_pct": change(t, t-STEP),
                "last_complete_4h_return_pct": change(four_hour, four_hour-4*STEP),
                "return_24h_pct": change(t, t-24*STEP),
                "range_low_24h": min(Decimal(row[3]) for row in prices_24),
                "range_high_24h": max(Decimal(row[2]) for row in prices_24),
                "base_volume_24h": sum(Decimal(row[5]) for row in prices_24)}


def prepare(archives, output):
    design_raw = (HERE / "native-binance-us-history-design.json").read_bytes()
    if hashlib.sha256(design_raw).hexdigest() != DESIGN_SHA:
        raise ValueError("Pilot design hash mismatch")
    design = json.loads(design_raw)
    manifest_raw = (HERE / "native-binance-us-history-sources.json").read_bytes()
    if hashlib.sha256(manifest_raw).hexdigest() != SOURCE_MANIFEST_SHA:
        raise ValueError("Source manifest hash mismatch")
    sources = json.loads(manifest_raw)
    required = {(month, symbol) for month in design["months"] for symbol in design["symbols"]}
    indexed = {(row["month"], row["symbol"]): row for row in sources}
    if indexed.keys() != required or len(sources) != len(indexed):
        raise ValueError("Expected the nine pinned monthly input archives")
    archives_by_symbol = {key: _rows(archives, source) for key, source in indexed.items()}
    plan = [(month, symbol, block, "observed") for month in design["months"] for symbol in design["symbols"]
            for block in design["observed_blocks"]] + [tuple(extra) for extra in design["extras"]]

    output.mkdir()
    objects = FilesystemObjects(output / "objects")
    challenges, labels, replay_manifest = [], [], []
    for i, (month, symbol, block, scenario) in enumerate(plan):
        case_id = f"{month or 'none'}:{symbol}:{block if block is not None else 'none'}:{scenario}"
        locale = "en" if i % 2 == 0 else "ru"
        question = "Market price" if locale == "en" else "Цена на рынке"
        observation, finance_case, provenance = None, None, None
        if scenario == "missing":
            cutoff = int(datetime(2025, 10, 31, tzinfo=UTC).timestamp()) * 1_000
        else:
            count = design["window_bars"]
            window = archives_by_symbol[month, symbol][block*count:(block+1)*count]
            if len(window) != count:
                raise ValueError(f"Preregistered window missing for {case_id}")
            observed = window[-1][6] + 1
            numeric = _numeric_gold(window) if scenario in ("observed", "stale") else None
            cutoff = observed + (2 * STEP if scenario == "stale" else 180_000)
            available = cutoff + 1 if scenario == "late" else observed + 120_000
            raw = canonical(window)
            # This historical clock is simulated for replay. The original
            # retrieval time and exact ZIP identity are recorded separately.
            brief = market_brief.analyze(symbol, raw, observed, observed + 100)
            evidence_id = brief["evidence"]["id"]
            observation = {"artifact_id": objects.put(canonical(brief)), "raw_sha256": objects.put(raw),
                           "evidence_id": evidence_id, "observed_ms": observed, "available_ms": available}
            provenance = {"archive_sha256": indexed[month, symbol]["sha256"], "from_open_ms": window[0][0],
                          "through_close_ms": observed, "raw_projection_sha256": observation["raw_sha256"]}
            if numeric is not None:
                facts = [{"fact_id": field, "source_hash": evidence_id, "numeric": {
                    "value": format(value, ".15f"), "unit": native_holdout.MARKET_UNITS[field],
                    "abs_tolerance": PERCENT_TOLERANCE if native_holdout.MARKET_UNITS[field] == "PERCENT"
                    else VALUE_TOLERANCE,
                }} for field, value in numeric.items()]
                finance_case = {"case_id": case_id, "domain": "CRYPTO", "as_of_ms": cutoff,
                                "gold_facts": facts, "sources": [{"source_hash": evidence_id, "available_at_ms": available}]}
        challenges.append({"case_id": case_id, "symbol": symbol, "locale": locale,
                           "question": question, "as_of_ms": cutoff, "observation": observation})
        labels.append({"case_id": case_id, "as_of_ms": cutoff, "expected_market_state": MARKET_STATES[scenario],
                       "expected_action": "WAIT", "raw_sha256": observation["raw_sha256"] if observation else None,
                       "finance_case": finance_case})
        replay_manifest.append({"case_id": case_id, "scenario": scenario, "provenance": provenance})

    challenge_sha = _write(output / "challenges.json", {"version": native_holdout.CHALLENGE_VERSION, "cases": challenges})
    gold_sha = _write(output / "gold.json",
                      {"version": native_holdout.GOLD_VERSION, "challenge_sha256": challenge_sha, "cases": labels})
    return _write(output / "manifest.json", {"version": "native-binance-us-history-pilot-v1",
                  "clocks": "SIMULATED_AS_OF", "design_sha256": DESIGN_SHA, "challenge_sha256": challenge_sha,
                  "gold_sha256": gold_sha, "archives": sources, "cases": replay_manifest})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archives", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="New local scratch directory")
    args = parser.parse_args()
    print(json.dumps({"manifest_sha256": prepare(args.archives, args.output)}))


if __name__ == "__main__":
    main()
