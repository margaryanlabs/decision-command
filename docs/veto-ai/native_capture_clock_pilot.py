"""Replay Native at the measured readiness boundary of a local market archive."""
from __future__ import annotations

import argparse
from email.utils import parsedate_to_datetime
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode

from veto_research import hypothesis_book, market_brief, native_holdout
from veto_research.market import canonical
from veto_research.objects import FilesystemObjects
from native_binance_us_history_pilot import PERCENT_TOLERANCE, VALUE_TOLERANCE, _numeric_gold, _write


def _capture(input_dir, symbol):
    with (input_dir / f"{symbol}-receipt.json").open("rb") as handle:
        metadata = handle.read(4097)
    if len(metadata) > 4096:
        raise ValueError(f"Oversized capture receipt for {symbol}")
    receipt = json.loads(metadata)
    fields = {"symbol", "source_url", "requested_ms", "received_ms", "http_date", "http_age", "raw_sha256"}
    if not isinstance(receipt, dict) or set(receipt) != fields:
        raise ValueError(f"Invalid capture receipt fields for {symbol}")
    source_url = market_brief.URL + "?" + urlencode({"symbol": symbol, "interval": "1h", "limit": market_brief.LIMIT})
    requested = receipt["requested_ms"]
    received = receipt["received_ms"]
    if (receipt["symbol"] != symbol or receipt["source_url"] != source_url
            or not hypothesis_book.stamp(requested) or not hypothesis_book.stamp(received) or received < requested):
        raise ValueError(f"Invalid capture identity or clock for {symbol}")
    with (input_dir / f"{symbol}.json").open("rb") as handle:
        raw = handle.read(market_brief.MAX_BYTES + 1)
    if len(raw) > market_brief.MAX_BYTES or hashlib.sha256(raw).hexdigest() != receipt["raw_sha256"]:
        raise ValueError(f"Invalid capture bytes for {symbol}")
    http_date_consistent = None
    if receipt.get("http_date") and receipt.get("http_age") in (None, "0"):
        server_date = parsedate_to_datetime(receipt["http_date"])
        if server_date.tzinfo is None:
            raise ValueError(f"HTTP Date timezone missing for {symbol}")
        server_ms = int(server_date.timestamp()) * 1_000
        http_date_consistent = requested <= server_ms + 999 and server_ms <= received
    return receipt, raw, http_date_consistent


def prepare(input_dir, output, *, clock=market_brief.now_ms):
    # Validate all requests before creating the output. The recorded HTTP
    # response is used to check capture timing at the client.
    inputs = {symbol: _capture(input_dir, symbol) for symbol in market_brief.SYMBOLS}
    output.mkdir()
    objects = FilesystemObjects(output / "objects")
    cases, gold, clocks = [], [], []
    for symbol, (receipt, raw, http_date_consistent) in inputs.items():
        requested, received = receipt["requested_ms"], receipt["received_ms"]
        archive = market_brief.analyze(symbol, raw, requested, received)
        evidence = archive["evidence"]
        observed = evidence["observation_time_ms"]
        expires = observed + 2 * market_brief.STEP
        artifact_id = objects.put(canonical(archive))
        raw_sha = objects.put(raw)
        local_ready = clock()
        if not hypothesis_book.stamp(local_ready) or not received <= local_ready < expires:
            raise ValueError(f"Local archive readiness unsuitable for fresh replay for {symbol}")
        observation = {"artifact_id": artifact_id, "raw_sha256": raw_sha, "evidence_id": evidence["id"],
                       "observed_ms": observed, "available_ms": local_ready}
        clocks.append({**receipt, "observed_ms": observed, "archive_ready_ms": local_ready,
                       "freshness_expires_ms": expires, "http_date_consistent": http_date_consistent,
                       "artifact_id": artifact_id, "evidence_id": evidence["id"]})
        window = sorted((row for row in json.loads(raw) if row[6] < requested), key=lambda row: row[0])
        numeric = _numeric_gold(window)
        facts = [{"fact_id": field, "source_hash": evidence["id"], "numeric": {
            "value": format(value, ".15f"), "unit": native_holdout.MARKET_UNITS[field],
            "abs_tolerance": PERCENT_TOLERANCE if native_holdout.MARKET_UNITS[field] == "PERCENT"
            else VALUE_TOLERANCE,
        }} for field, value in numeric.items()]
        for boundary, cutoff, state in (
            ("before", local_ready - 1, "UNAVAILABLE"),
            ("ready", local_ready, "OBSERVED"),
            ("expired", expires, "HISTORICAL_STALE"),
        ):
            for locale, question in (("en", "Market price"), ("ru", "Цена на рынке")):
                case_id = f"{symbol}:{boundary}:{locale}"
                cases.append({"case_id": case_id, "symbol": symbol, "locale": locale, "question": question,
                              "as_of_ms": cutoff, "observation": observation})
                finance_case = None
                if boundary != "before":
                    finance_case = {"case_id": case_id, "domain": "CRYPTO", "as_of_ms": cutoff,
                                    "gold_facts": facts,
                                    "sources": [{"source_hash": evidence["id"], "available_at_ms": local_ready}]}
                gold.append({"case_id": case_id, "as_of_ms": cutoff, "expected_market_state": state,
                             "expected_action": "WAIT", "raw_sha256": raw_sha, "finance_case": finance_case})
    challenges_sha = _write(output / "challenges.json", {"version": native_holdout.CHALLENGE_VERSION, "cases": cases})
    gold_sha = _write(output / "gold.json", {"version": native_holdout.GOLD_VERSION,
                      "challenge_sha256": challenges_sha, "cases": gold})
    return _write(output / "manifest.json", {"version": "native-local-capture-clock-v1",
                  "availability_basis": "LOCAL_OBJECTS_READY", "provider_publication_verified": False,
                  "capture_clocks": clocks, "challenge_sha256": challenges_sha, "gold_sha256": gold_sha})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", type=Path, required=True, help="Directory with raw HTTP bodies and capture receipts")
    parser.add_argument("--output", type=Path, required=True, help="New isolated local directory")
    args = parser.parse_args()
    print(json.dumps({"manifest_sha256": prepare(args.capture, args.output)}))


if __name__ == "__main__":
    main()
