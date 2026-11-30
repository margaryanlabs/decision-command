"""Paired VETO-versus-baseline evaluation on identical as-of financial cases.

Independent gold labels and sealed held-out case selection are prerequisites
provided by benchmark governance; this evaluator does NOT verify their origin.
No output of this module can authorize model promotion or trading.
"""
from __future__ import annotations

from collections import defaultdict
from random import Random
from pathlib import Path
from typing import Any
import argparse
import json

from .finance_benchmark import evaluate_finance_benchmark, validate_case, _numeric_match

VERSION = "veto-finance-paired-compare-v1"


def _scores(case: dict[str, Any], output: dict[str, Any]) -> float:
    validated = validate_case(case)
    expected = validated["expected"]
    matched: set[tuple[str, str]] = set()
    claimed = output["claims"]
    for item in claimed:
        pair = (item["fact_id"], item.get("source_hash"))
        if (isinstance(pair[1], str) and pair in expected
                and (pair not in validated["numeric"] or _numeric_match(item, validated["numeric"][pair]))):
            matched.add(pair)
    # Evidence-grounded fact F1: incorrect labelled values, duplicate claims and unsupported citation
    # lines increase the denominator and can never boost the numerator.
    return 2 * len(matched) / (len(expected) + len(claimed))


def _bounds(values: list[float], *, seed: int, replications: int = 1200) -> tuple[float, float]:
    # Paired bootstrap, resampling cases rather than individual claim records.
    # This is a descriptive interval only: cases can be correlated by issuer,
    # source document or release date, so independent statistical certification
    # requires a professionally designed cluster/temporal split.
    rng = Random(seed)
    size = len(values)
    samples = []
    for _ in range(replications):
        samples.append(sum(values[rng.randrange(size)] for _ in range(size)) / size)
    samples.sort()
    return round(samples[int(replications * .025)], 6), round(samples[int(replications * .975)], 6)


def compare_financial_models(
    cases: list[dict[str, Any]],
    outputs: list[dict[str, Any]],
    *,
    challenger: str,
    baseline: str,
    seed: int = 20261123,
    train_source_hashes: list[str] | None = None,
) -> dict[str, Any]:
    """Inspect identical case IDs and source clocks for two separately named models.

    Incomplete coverage fails closed. Every score is for evidence recall and
    precision only: it is not a risk-management, PnL or financial-knowledge score.
    """
    if not isinstance(challenger, str) or not isinstance(baseline, str) or challenger == baseline:
        raise ValueError("two distinct model identifiers are required")
    if not isinstance(seed, int) or isinstance(seed, bool) or not 0 <= seed <= 2**32 - 1:
        raise ValueError("invalid reproducibility seed")
    report = evaluate_finance_benchmark(cases, outputs, train_source_hashes=train_source_hashes)
    by_case = {case["case_id"]: case for case in cases}
    scores: dict[str, dict[str, float]] = {challenger: {}, baseline: {}}
    for output in outputs:
        name = output["model_id"]
        if name in scores:
            scores[name][output["case_id"]] = _scores(by_case[output["case_id"]], output)
    required = set(by_case)
    missing = {key: sorted(required - set(scores[key])) for key in (challenger, baseline)}
    identity = {
        "version": VERSION,
        "suite_hash": report["suite_hash"],
        "outputs_hash": report["outputs_hash"],
        "models": {"challenger": challenger, "baseline": baseline},
        "cases": len(cases),
        "domains": len({case["domain"] for case in cases}),
        "seed": seed,
        "scoring_revision": "numeric-label-aware-v2",
        "training_source_overlap_gate": report["training_source_overlap_gate"],
    }
    blocked = {
        **identity,
        "state": "INCOMPLETE_MATCHED_COMPARISON",
        "missing_by_model": {key: {"count": len(items), "sample_case_ids": items[:10]}
                             for key, items in missing.items()},
        "quality_claim": "NOT_ESTABLISHED",
        "grants_model_promotion_authority": False,
        "grants_execution_authority": False,
    }
    if any(missing[key] for key in missing):
        return blocked
    differences = {key: scores[challenger][key] - scores[baseline][key] for key in sorted(required)}
    domains: dict[str, list[float]] = defaultdict(list)
    for case_id, value in differences.items():
        domains[by_case[case_id]["domain"]].append(value)
    per_domain = {
        name: {"cases": len(values), "mean_delta": round(sum(values) / len(values), 6)}
        for name, values in sorted(domains.items())
    }
    difference_values = list(differences.values())
    interval = _bounds(difference_values, seed=seed)
    sufficient = len(cases) >= 100 and len(domains) >= 5 and all(len(v) >= 12 for v in domains.values())
    largest_regression = min((row["mean_delta"] for row in per_domain.values()), default=0.0)
    # Reproducible, conservative *research-review* signal; not a claim of
    # causal improvement or evidence of future trading profitability.
    review_signal = bool(sufficient and interval[0] > 0 and largest_regression >= -0.05)
    return {
        **identity,
        "state": "RESEARCH_COMPARISON_READY" if sufficient else "INSUFFICIENT_BREADTH",
        "matched_case_count": len(differences),
        "mean_challenger_score": round(sum(scores[challenger].values()) / len(cases), 6),
        "mean_baseline_score": round(sum(scores[baseline].values()) / len(cases), 6),
        "mean_paired_delta": round(sum(difference_values) / len(difference_values), 6),
        "case_bootstrap_ci_95": interval,
        "by_domain": per_domain,
        "review_signal": "REVIEW_ONLY" if review_signal else "NO_CONVINCING_RESEARCH_EDGE",
        "quality_claim": "NOT_ESTABLISHED",
        "limitations": [
            "Case-level bootstrap may be optimistic if cases share sources, issuers or dates.",
            "A representative sealed holdout and cluster-level paired significance are not certified here.",
            "Grounded fact F1 does not establish economic causal reasoning, live trading edge or general AI superiority.",
            "Repeated comparisons require multiple-testing control and an independent reviewer.",
        ],
        "grants_model_promotion_authority": False,
        "grants_execution_authority": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Paired, read-only VETO finance evidence comparison")
    parser.add_argument("--cases", type=Path, required=True)
    parser.add_argument("--outputs", type=Path, required=True)
    parser.add_argument("--challenger", required=True)
    parser.add_argument("--baseline", required=True)
    parser.add_argument("--seed", type=int, default=20261123)
    parser.add_argument("--train-source-hashes", type=Path, help="Optional JSON array of training source SHA-256 IDs")
    args = parser.parse_args()
    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    outputs = json.loads(args.outputs.read_text(encoding="utf-8"))
    source_hashes = json.loads(args.train_source_hashes.read_text(encoding="utf-8")) if args.train_source_hashes else None
    result = compare_financial_models(cases, outputs, challenger=args.challenger,
                                      baseline=args.baseline, seed=args.seed,
                                      train_source_hashes=source_hashes)
    print(json.dumps(result, ensure_ascii=False, sort_keys=True, allow_nan=False))


if __name__ == "__main__":
    main()
