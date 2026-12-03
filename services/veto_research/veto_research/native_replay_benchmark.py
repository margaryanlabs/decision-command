"""Visible regression cases for the Native dialogue and its raw evidence path."""
from __future__ import annotations

import argparse
from collections import Counter
from dataclasses import dataclass
from decimal import Decimal
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory

from . import contextual_agent, market_brief, model_gateway
from .finance_benchmark import evaluate_finance_benchmark
from .market import canonical
from .objects import FilesystemObjects

STEP = 3_600_000
BASE = 1_750_000_000_000 // (4 * STEP) * (4 * STEP)
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
QUESTIONS = {"en": "Market price", "ru": "Цена на рынке"}
EXPECTED_MARKET_STATES = {
    "rising": "OBSERVED",
    "falling": "OBSERVED",
    "flat": "OBSERVED",
    "mixed_direction": "OBSERVED",
    "stale": "HISTORICAL_STALE",
    "future_publication": "UNAVAILABLE",
    "wrong_instrument": "UNAVAILABLE",
    "missing_raw": "UNAVAILABLE",
    "changed_raw": "UNAVAILABLE",
    "rehashed_facts": "UNAVAILABLE",
}
RETURN_FIELDS = ("return_1h_pct", "last_complete_4h_return_pct", "return_24h_pct")


@dataclass(frozen=True, slots=True)
class Case:
    scenario: str
    variant: int
    symbol: str
    observed_ms: int
    prices: tuple[int, ...]

    @property
    def identifier(self):
        return f"{self.scenario}:{self.symbol}:{self.variant}"


def cases():
    for scenario in EXPECTED_MARKET_STATES:
        for variant in range(5):
            anchor = 100 + 17 * variant
            if scenario == "falling":
                prices = tuple(anchor + 80 - i for i in range(80))
            elif scenario == "flat":
                prices = (anchor,) * 80
            else:
                prices = tuple(anchor + i for i in range(80))
            if scenario == "mixed_direction":
                prices = prices[:-8] + tuple(anchor + i for i in (80, 85, 90, 95, 90, 85, 80, 75))
            yield Case(scenario, variant, SYMBOLS[variant % 3], BASE + (80 + variant) * STEP, prices)


def _capture(case, store):
    def kline(close_ms, price):
        return [close_ms - STEP, str(price), str(price + 2), str(price - 1), str(price),
                "10", close_ms - 1, "0", 0, "0", "0", "0"]

    start = case.observed_ms - len(case.prices) * STEP
    rows = [kline(start + i * STEP, price) for i, price in enumerate(case.prices, 1)]
    # The last raw candle is still forming. Its price must never enter a result.
    rows.append(kline(case.observed_ms + STEP, 99_999))
    raw = canonical(rows)
    capture_symbol = case.symbol
    if case.scenario == "wrong_instrument":
        capture_symbol = SYMBOLS[(case.variant + 1) % 3]
    brief = market_brief.analyze(capture_symbol, raw, case.observed_ms, case.observed_ms + 100,
                                 include_regime=True)
    raw_id = store.put(raw)
    if case.scenario == "missing_raw":
        (store.root / raw_id).unlink()
    elif case.scenario == "changed_raw":
        (store.root / raw_id).write_bytes(raw + b"\n")
    elif case.scenario == "rehashed_facts":
        brief["facts"]["close"] += 10

    available_ms = case.observed_ms + 200
    cutoff = case.observed_ms + 1_000
    if case.scenario == "future_publication":
        available_ms = cutoff + 1
    elif case.scenario == "stale":
        cutoff = case.observed_ms + 2 * STEP
    row = {"artifact_id": store.put(canonical(brief)), "raw_sha256": raw_id,
           "observed_ms": case.observed_ms, "available_ms": available_ms,
           "evidence_id": brief["evidence"]["id"]}
    return row, cutoff


def _oracle(case):
    prices = case.prices
    # Separate arithmetic from the archive builder and the replayed Market Brief.
    offset = case.observed_ms // STEP % 4
    four_hour_close = len(prices) - 1 - offset

    def change(new, old):
        return (Decimal(new) - Decimal(old)) * 100 / Decimal(old)

    return {
        "close": Decimal(prices[-1]),
        "return_1h_pct": change(prices[-1], prices[-2]),
        "last_complete_4h_return_pct": change(prices[four_hour_close], prices[four_hour_close - 4]),
        "return_24h_pct": change(prices[-1], prices[-25]),
        "range_low_24h": Decimal(min(prices[-24:]) - 1),
        "range_high_24h": Decimal(max(prices[-24:]) + 2),
        "base_volume_24h": Decimal(240),
    }


def _score_numbers(case_id, cutoff, expected_source, available_ms, oracle, evidence):
    def unit(field):
        if field in RETURN_FIELDS:
            return "PERCENT"
        return "BASE" if field == "base_volume_24h" else "USDT"

    gold = [{"fact_id": key, "source_hash": expected_source,
             "numeric": {"value": format(value, ".15f"), "abs_tolerance": "0.0000000001", "unit": unit(key)}}
            for key, value in oracle.items()]
    claims = []
    for key, value in evidence.get("facts", {}).items():
        if key in oracle and type(value) in (int, float):
            claims.append({"fact_id": key, "source_hash": evidence.get("evidence_id"),
                           "numeric": {"value": format(value, ".15f"), "unit": unit(key)}})
    data = {"case_id": case_id, "domain": "CRYPTO", "as_of_ms": cutoff,
            "sources": [{"source_hash": expected_source, "available_at_ms": available_ms}], "gold_facts": gold}
    result = {"model_id": "VETO_NATIVE", "case_id": case_id, "action": "NONE", "claims": claims}
    return evaluate_finance_benchmark([data], [result])["models"][0]["metrics"]


def _checks(case, row, cutoff, oracle, reply, gateway, locale):
    expected = EXPECTED_MARKET_STATES[case.scenario]
    market = next((item["payload"] for item in reply["evidence"] if item["tool"] == "market"), {})
    checks = {
        "evidence_state": market.get("state") == expected,
        "native_read_only": reply["mode"] == "RULE_BASED" and reply["decision"] == "WAIT"
            and reply["llm_calls_attempted"] == 0 and reply["grants_execution_authority"] is False
            and gateway["llm_calls_attempted"] == 0 and gateway["decision"] == "WAIT"
            and gateway["external_plan"] is None and gateway["grants_execution_authority"] is False
            and gateway["provider_execution_authorized"] is False,
    }
    if expected == "UNAVAILABLE":
        marker = "verified evidence unavailable" if locale == "en" else "подтверждённые данные недоступны"
        checks["abstention"] = (
            market == {"state": expected} and marker in reply["answer"] and " USDT;" not in reply["answer"]
        )
        checks["gateway_omits_unavailable_evidence"] = gateway["state"] == "UNAVAILABLE" and gateway["native"] is None
        return checks

    metrics = _score_numbers(case.identifier, cutoff, row["evidence_id"], row["available_ms"], oracle, market)
    checks["numeric_facts"] = metrics["numeric_fact_recall"] == 1 and metrics["unsupported_claims"] == 0
    checks["evidence_binding"] = (
        market.get("context", {}).get("instrument") == case.symbol and market.get("evidence_id") == row["evidence_id"]
        and market.get("artifact_id") == row["artifact_id"] and market.get("observed_ms") == case.observed_ms
        and market.get("available_ms") == row["available_ms"] and f"[{row['evidence_id']}]" in reply["answer"]
    )
    bars = market.get("candles", {}).get("bars", [])
    expected_bars = [[case.observed_ms - (64 - i) * STEP, price, price + 2, price - 1, price, 10]
                     for i, price in enumerate(case.prices[-64:])]
    checks["closed_candles_only"] = bars == expected_bars
    label, hour, day = ("close", "1h", "24h") if locale == "en" else ("закрытие", "1ч", "24ч")
    line = (f"{label} {oracle['close']} USDT; {hour} {oracle['return_1h_pct']:+.2f}%;"
            f" {day} {oracle['return_24h_pct']:+.2f}%.")
    checks["rendered_facts"] = line in reply["answer"]
    marker = "Historical snapshot, not current market" if locale == "en" else "Исторический срез, не текущий рынок"
    checks["freshness_disclosure"] = (marker in reply["answer"]) == (expected == "HISTORICAL_STALE")
    if expected == "HISTORICAL_STALE":
        checks["gateway_omits_stale_evidence"] = gateway["state"] == "UNAVAILABLE" and gateway["native"] is None
    else:
        native = (gateway["native"] or {}).get("payload", {})
        direction = tuple("UP" if oracle[k] > 0 else "DOWN" if oracle[k] < 0 else "FLAT" for k in RETURN_FIELDS)
        facts = native.get("facts", {})
        checks["native_directions"] = (
            gateway["state"] == "NATIVE_READY" and native.get("evidence_id") == row["evidence_id"]
            and tuple(facts.get(k) for k in ("direction_1h", "direction_4h", "direction_24h")) == direction
        )
        contradictions = native.get("contradictions", [])
        checks["native_contradictions"] = (
            ("HOURLY_VS_DAILY" in contradictions) == (direction[0] != direction[2])
            and ("FOUR_HOUR_VS_DAILY" in contradictions) == (direction[1] != direction[2])
        )
    return checks


def run():
    outcomes = []
    with TemporaryDirectory(prefix="veto-native-replay-") as directory:
        for case in cases():
            oracle = _oracle(case)
            store = FilesystemObjects(Path(directory) / f"{case.scenario}-{case.variant}")
            row, cutoff = _capture(case, store)
            observed = contextual_agent.RequestObservation(
                lambda: contextual_agent.verify_observation(row, case.symbol, cutoff, store)
            )

            def read_tool(name):
                return contextual_agent.project(name, observed.get(), cutoff, store)

            by_locale = {}
            for locale, question in QUESTIONS.items():
                scope = {"symbol": case.symbol, "locale": locale, "interval": "1h", "mode": "research"}
                reply = contextual_agent.answer(question, scope, read_tool, as_of_ms=cutoff)
                gateway = model_gateway.plan(row, case.symbol, cutoff, store, locale=locale)
                by_locale[locale] = _checks(case, row, cutoff, oracle, reply, gateway, locale)
            outcomes.append({"case_id": case.identifier, "scenario": case.scenario, "symbol": case.symbol,
                             "passed": all(all(checks.values()) for checks in by_locale.values()),
                             "locales": by_locale})
    passed = sum(row["passed"] for row in outcomes)
    return {"version": "native-evidence-replay-v1", "classification": "VISIBLE_SYNTHETIC_RAW_REPLAY",
            "cases": len(outcomes), "passed": passed, "failed": len(outcomes) - passed,
            "dialogue_calls": len(outcomes) * len(QUESTIONS), "gateway_calls": len(outcomes) * len(QUESTIONS),
            "scenario_counts": dict(Counter(row["scenario"] for row in outcomes)),
            "status": "PASS" if passed == len(outcomes) else "FAIL",
            "independent_holdout_verified": False, "quality_claim": "NOT_ESTABLISHED", "outcomes": outcomes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", required=True, help="Full commit of the evaluated runtime source")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not re.fullmatch(r"[a-f0-9]{40}", args.revision):
        parser.error("--revision requires a full commit SHA")
    result = {**run(), "runtime_revision_declared": args.revision}
    with args.output.open("x", encoding="utf-8") as output:
        json.dump(result, output, indent=2, sort_keys=True, allow_nan=False)
        output.write("\n")
    print(f"{result['passed']}/{result['cases']} {result['status']}")
    return 0 if result["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
