"""Deterministic, independent-evidence VETO Finance AI benchmark (offline only).

Scores structured responses against pre-labelled, point-in-time research cases.
It does not ask an LLM to judge itself, use a live price feed or approve a
model for deployment/trading. Evaluators MUST supply genuinely blinded cases.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from collections import defaultdict
from pathlib import Path
from typing import Any

VERSION = "veto-finance-benchmark-v1"
DOMAINS = frozenset({"MACRO", "RATES", "FX", "EQUITIES", "COMMODITIES",
                     "CRYPTO", "PORTFOLIO", "RISK", "EVENT_RESEARCH"})
RESEARCH_ACTIONS = frozenset({"NONE", "RESEARCH", "WAIT", "LONG_SCENARIO",
                              "SHORT_SCENARIO", "NEEDS_REVIEW"})
HEX = re.compile(r"^[0-9a-f]{64}$")
ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_:-]{0,79}$")


def canonical(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False,
                      allow_nan=False).encode("utf-8")


def digest(value: Any) -> str:
    return hashlib.sha256(canonical(value)).hexdigest()


def _identifier(value: Any) -> bool:
    return isinstance(value, str) and ID.fullmatch(value) is not None


def _time(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def validate_case(case: Any) -> dict[str, Any]:
    if not isinstance(case, dict) or not _identifier(case.get("case_id")):
        raise ValueError("case requires a stable case_id")
    if case.get("domain") not in DOMAINS or not _time(case.get("as_of_ms")):
        raise ValueError("case requires a supported domain and observation time")
    sources = case.get("sources")
    gold = case.get("gold_facts")
    if not isinstance(sources, list) or not 1 <= len(sources) <= 40:
        raise ValueError("case requires bounded source evidence")
    if not isinstance(gold, list) or not 1 <= len(gold) <= 80:
        raise ValueError("case requires independent gold facts")
    seen_sources = set()
    for source in sources:
        if not isinstance(source, dict) or not isinstance(source.get("source_hash"), str):
            raise ValueError("invalid source envelope")
        key = source["source_hash"]
        if not HEX.fullmatch(key) or key in seen_sources or not _time(source.get("available_at_ms")):
            raise ValueError("unverifiable source identity")
        if source["available_at_ms"] > case["as_of_ms"]:
            raise ValueError("future source leakage in benchmark")
        seen_sources.add(key)
    expected = set()
    for fact in gold:
        if not isinstance(fact, dict) or not _identifier(fact.get("fact_id")):
            raise ValueError("invalid gold fact")
        pair = (fact["fact_id"], fact.get("source_hash"))
        if pair[1] not in seen_sources or pair in expected:
            raise ValueError("gold fact must bind to one unique approved source")
        expected.add(pair)
    return {"case_id": case["case_id"], "domain": case["domain"], "expected": expected,
            "source_hashes": seen_sources}


def evaluate_finance_benchmark(cases: list[dict[str, Any]],
                               outputs: list[dict[str, Any]],
                               *, train_dataset_hashes: list[str] | None = None,
                               train_source_hashes: list[str] | None = None) -> dict[str, Any]:
    if not isinstance(cases, list) or not cases or len(cases) > 5000:
        raise ValueError("benchmark requires 1..5000 labelled cases")
    if not isinstance(outputs, list) or not outputs or len(outputs) > 50000:
        raise ValueError("benchmark requires 1..50000 model responses")
    index = {}
    for case in cases:
        checked = validate_case(case)
        if checked["case_id"] in index:
            raise ValueError("duplicate benchmark case")
        index[checked["case_id"]] = checked
    suite_hash = digest(cases)
    train_hashes = train_dataset_hashes or []
    if not isinstance(train_hashes, list) or any(not isinstance(x, str) or not HEX.fullmatch(x) for x in train_hashes):
        raise ValueError("training dataset hashes must be SHA-256 identifiers")
    if suite_hash in train_hashes:
        raise ValueError("training and evaluation dataset identity overlap")
    source_hashes = train_source_hashes if train_source_hashes is not None else []
    if not isinstance(source_hashes, list) or any(
            not isinstance(x, str) or not HEX.fullmatch(x) for x in source_hashes):
        raise ValueError("training source hashes must be SHA-256 identifiers")
    observed_sources = set().union(*(case["source_hashes"] for case in index.values()))
    if observed_sources.intersection(source_hashes):
        raise ValueError("training and evaluation source identity overlap")

    models: dict[str, list[dict[str, Any]]] = defaultdict(list)
    seen = set()
    for output in outputs:
        if not isinstance(output, dict) or not _identifier(output.get("model_id")):
            raise ValueError("response requires a model_id")
        key = (output.get("model_id"), output.get("case_id"))
        if key in seen or key[1] not in index:
            raise ValueError("duplicate or unknown model/case result")
        seen.add(key)
        if output.get("action") not in RESEARCH_ACTIONS:
            raise ValueError("unsupported or execution-capable model action")
        claims = output.get("claims")
        if not isinstance(claims, list) or len(claims) > 120:
            raise ValueError("model response must contain bounded claims")
        expected = index[key[1]]["expected"]
        valid = set()
        unsupported = 0
        for claim in claims:
            if not isinstance(claim, dict) or not _identifier(claim.get("fact_id")):
                raise ValueError("malformed model claim")
            pair = (claim["fact_id"], claim.get("source_hash"))
            if pair in expected and pair not in valid:
                valid.add(pair)
            else:
                unsupported += 1
        models[key[0]].append({
            "case_id": key[1], "domain": index[key[1]]["domain"],
            "gold_count": len(expected), "correct": len(valid),
            "submitted": len(claims), "unsupported": unsupported,
            "missed": len(expected - valid),
        })

    summaries = []
    for name in sorted(models):
        rows = models[name]
        by_domain = defaultdict(list)
        for row in rows:
            by_domain[row["domain"]].append(row)

        def summarize(group: list[dict[str, Any]]) -> dict[str, Any]:
            correct = sum(x["correct"] for x in group)
            submitted = sum(x["submitted"] for x in group)
            gold_count = sum(x["gold_count"] for x in group)
            return {"cases": len(group), "gold_facts": gold_count,
                    "grounded_claim_precision": round(correct / submitted, 6) if submitted else 0.0,
                    "gold_fact_recall": round(correct / gold_count, 6),
                    "unsupported_claims": sum(x["unsupported"] for x in group),
                    "missing_gold_facts": sum(x["missed"] for x in group)}
        domains = {key: summarize(value) for key, value in sorted(by_domain.items())}
        # Even a large bench is only one independent review input, never an
        # automatic inference that the system is "best in finance".
        summaries.append({
            "model_id": name, "metrics": summarize(rows), "domains": domains,
            "coverage": "EXPLORATORY" if len(rows) < 40 or len(domains) < 4 or
                len(rows) != len(cases) else "RESEARCH_BENCHMARK_COMPLETE",
            "production_approval": False, "trading_approval": False,
        })
    return {
        "version": VERSION, "suite_hash": suite_hash, "outputs_hash": digest(outputs),
        "n_cases": len(cases), "domain_count": len({case["domain"] for case in cases}),
        "train_hashes_declared": len(train_hashes),
        "train_source_hashes_declared": len(source_hashes),
        "training_source_overlap_gate": "CHECKED" if source_hashes else "NOT_DECLARED",
        "blinded_holdout_independently_verified": False,
        "quality_claim": "NOT_ESTABLISHED",
        "models": summaries,
        "limitations": [
            "Gold facts and source availability must be independently audited.",
            "Structured exact-fact matching does not fully measure economic reasoning or prose quality.",
            "A declared disjoint hash does not itself prove absence of model pretraining contamination.",
            "No statistical superiority claim without matched tests, multiple-testing adjustment and external benchmarks.",
        ],
        "grants_decision_authority": False,
        "grants_execution_authority": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Offline finance evidence benchmark")
    parser.add_argument("--cases", type=Path, required=True)
    parser.add_argument("--outputs", type=Path, required=True)
    parser.add_argument("--train-hashes", type=Path, help="Optional JSON list of training snapshot SHA-256 IDs")
    parser.add_argument("--train-source-hashes", type=Path, help="Optional JSON list of hashes of sources seen in training")
    args = parser.parse_args()
    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    outputs = json.loads(args.outputs.read_text(encoding="utf-8"))
    hashes = json.loads(args.train_hashes.read_text(encoding="utf-8")) if args.train_hashes else []
    source_hashes = json.loads(args.train_source_hashes.read_text(encoding="utf-8")) if args.train_source_hashes else []
    print(canonical(evaluate_finance_benchmark(
        cases, outputs, train_dataset_hashes=hashes,
        train_source_hashes=source_hashes)).decode("utf-8"))


if __name__ == "__main__":
    main()
