"""Run Native on frozen spot archives and score against separately sealed labels."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re

from . import contextual_agent, finance_benchmark, hypothesis_book, market_brief
from .objects import FilesystemObjects

CHALLENGE_VERSION = "native-spot-holdout-challenges-v1"
SUBMISSION_VERSION = "native-spot-holdout-submission-v1"
GOLD_VERSION = "native-spot-holdout-gold-v1"
MAX_FILE_BYTES = 16 * 1024 * 1024
MAX_CASES = 500
MARKET_UNITS = {
    "close": "USDT",
    "return_1h_pct": "PERCENT",
    "last_complete_4h_return_pct": "PERCENT",
    "return_24h_pct": "PERCENT",
    "range_low_24h": "USDT",
    "range_high_24h": "USDT",
    "base_volume_24h": "BASE",
}
VISIBLE_MARKET_STATES = {"OBSERVED", "HISTORICAL_STALE"}
MARKET_STATES = VISIBLE_MARKET_STATES | {"NO_VERIFIED_OBSERVATION", "UNAVAILABLE", "MARKET_NOT_REQUESTED"}


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _keys(value, expected):
    return isinstance(value, dict) and set(value) == set(expected.split())


def _sha(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def _case_id(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_:-]{0,79}", value) is not None


def _revision(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{40}", value) is not None


def _read_pinned(path, expected):
    _require(_sha(expected), "Expected SHA-256 is required")
    with path.open("rb") as handle:
        raw = handle.read(MAX_FILE_BYTES + 1)
    _require(len(raw) <= MAX_FILE_BYTES, "Holdout file exceeds size limit")
    _require(hashlib.sha256(raw).hexdigest() == expected, "Holdout file hash mismatch")
    return json.loads(raw)


def _write(path, receipt):
    data = finance_benchmark.canonical(receipt) + b"\n"
    with path.open("xb") as output:
        output.write(data)
    return hashlib.sha256(data).hexdigest()


def _index(rows):
    _require(isinstance(rows, list) and 1 <= len(rows) <= MAX_CASES, "Expected 1 to 500 holdout cases")
    index = {}
    for row in rows:
        case_id = row.get("case_id") if isinstance(row, dict) else None
        _require(_case_id(case_id) and case_id not in index, "Invalid or duplicate holdout case ID")
        _require(hypothesis_book.stamp(row.get("as_of_ms")), "Invalid evaluation cutoff")
        index[case_id] = row
    return index


def _validate_challenge(case):
    _require(_keys(case, "case_id symbol locale question as_of_ms observation"), "Invalid challenge fields")
    _require(case["symbol"] in market_brief.SYMBOLS and case["locale"] in ("en", "ru"), "Unsupported challenge scope")
    question = case["question"]
    _require(isinstance(question, str) and 3 <= len(question.strip()) <= len(question) <= 1600
             and not contextual_agent.SENSITIVE.search(question), "Invalid challenge question")
    observation = case["observation"]
    if observation is not None:
        _require(_keys(observation, "artifact_id raw_sha256 evidence_id observed_ms available_ms"),
                 "Invalid observation index fields")
        _require(all(_sha(observation[key]) for key in ("artifact_id", "raw_sha256", "evidence_id")),
                 "Invalid observation identity")
        _require(all(hypothesis_book.stamp(observation[key]) for key in ("observed_ms", "available_ms")),
                 "Invalid observation timestamps")


def _answer(case, objects):
    symbol, cutoff = case["symbol"], case["as_of_ms"]
    observation = contextual_agent.RequestObservation(
        lambda: contextual_agent.verify_observation(case["observation"], symbol, cutoff, objects)
    )

    def read_tool(name):
        if name not in ("market", "challenge"):
            return {"state": "UNAVAILABLE"}
        return contextual_agent.project(name, observation.get(), cutoff, objects)

    scope = {"symbol": symbol, "locale": case["locale"], "interval": "1h", "mode": "research"}
    reply = contextual_agent.answer(case["question"], scope, read_tool, as_of_ms=cutoff)
    _require(reply["mode"] == "RULE_BASED" and reply["llm_calls_attempted"] == 0
             and reply["grants_execution_authority"] is False, "Unexpected Native execution mode")
    market = next((row["payload"] for row in reply["evidence"] if row["tool"] == "market"), {})
    state = market.get("state", "MARKET_NOT_REQUESTED")
    claims = []
    if state in VISIBLE_MARKET_STATES:
        for field, unit in MARKET_UNITS.items():
            value = market["facts"].get(field)
            if type(value) in (float, int):
                claims.append({"fact_id": field, "source_hash": market["evidence_id"],
                               "numeric": {"value": format(value, ".15f"), "unit": unit}})
    return {"case_id": case["case_id"], "as_of_ms": cutoff, "market_state": state,
            "action": reply["decision"], "claims": claims,
            "raw_sha256": case["observation"]["raw_sha256"] if case["observation"] is not None else None}


def run_frozen(challenges, objects, *, challenge_sha256, revision):
    _require(_sha(challenge_sha256), "Invalid challenge hash")
    _require(_revision(revision), "Full source revision is required")
    _require(_keys(challenges, "version cases") and challenges["version"] == CHALLENGE_VERSION,
             "Invalid challenge manifest")
    cases = _index(challenges["cases"])
    for case in cases.values():
        _validate_challenge(case)
    responses = [_answer(case, objects) for case in cases.values()]
    return {"version": SUBMISSION_VERSION, "challenge_sha256": challenge_sha256,
            "runtime_revision_declared": revision, "responses": responses}


def score_frozen(submission, gold, *, train_source_hashes=None):
    _require(_keys(submission, "version challenge_sha256 runtime_revision_declared responses")
             and submission["version"] == SUBMISSION_VERSION, "Invalid submission manifest")
    _require(_keys(gold, "version challenge_sha256 cases") and gold["version"] == GOLD_VERSION,
             "Invalid gold manifest")
    challenge_sha = submission["challenge_sha256"]
    _require(_sha(challenge_sha) and gold["challenge_sha256"] == challenge_sha, "Submission and gold belong to different challenges")
    _require(_revision(submission["runtime_revision_declared"]), "Full source revision is required")
    training = [] if train_source_hashes is None else train_source_hashes
    _require(isinstance(training, list) and all(_sha(source) for source in training), "Invalid training source manifest")
    train_sources = set(training)
    responses, labels = _index(submission["responses"]), _index(gold["cases"])
    _require(responses.keys() == labels.keys(), "Submission and gold case IDs differ")

    finance_cases, finance_outputs, results = [], [], []
    for case_id, label in labels.items():
        response = responses[case_id]
        _require(_keys(label, "case_id as_of_ms expected_market_state expected_action raw_sha256 finance_case")
                 and _keys(response, "case_id as_of_ms market_state action raw_sha256 claims"), "Invalid case or response fields")
        _require(label["as_of_ms"] == response["as_of_ms"], "Submission and gold use different cutoffs")
        raw_sha = label["raw_sha256"]
        _require((raw_sha is None or _sha(raw_sha)) and raw_sha == response["raw_sha256"],
                 "Submission and gold use different raw evidence")
        _require(raw_sha not in train_sources, "Training and evaluation raw source identity overlap")
        expected, state = label["expected_market_state"], response["market_state"]
        _require(isinstance(expected, str) and expected in MARKET_STATES
                 and isinstance(state, str) and state in MARKET_STATES, "Unrecognized market state")
        _require(isinstance(label["expected_action"], str) and label["expected_action"] in finance_benchmark.RESEARCH_ACTIONS
                 and isinstance(response["action"], str) and response["action"] in finance_benchmark.RESEARCH_ACTIONS,
                 "Invalid research action")
        claims = response["claims"]
        _require(isinstance(claims, list) and len(claims) <= 120, "Invalid structured claims")
        finance_case = label["finance_case"]
        if expected in VISIBLE_MARKET_STATES:
            checked = finance_benchmark.validate_case(finance_case)
            _require(checked["case_id"] == case_id and finance_case["as_of_ms"] == label["as_of_ms"]
                     and checked["domain"] == "CRYPTO", "Finance labels disagree with the frozen case")
            numeric_units = {field: signature[2] for (field, _), signature in checked["numeric"].items()}
            _require(raw_sha is not None and len(checked["source_hashes"]) == 1
                     and len(checked["expected"]) == len(MARKET_UNITS) and numeric_units == MARKET_UNITS,
                     "Visible market evidence requires all seven labelled facts and one source")
            finance_cases.append(finance_case)
            finance_outputs.append({"model_id": "VETO_NATIVE", "case_id": case_id,
                                    "action": response["action"], "claims": claims})
        else:
            _require(finance_case is None, "Withheld evidence cannot be assigned numeric gold")
        results.append({"case_id": case_id, "market_state_correct": state == expected,
                        "action_correct": response["action"] == label["expected_action"],
                        "claims_when_withheld": len(claims) if expected not in VISIBLE_MARKET_STATES else 0})

    numeric = None
    if finance_cases:
        numeric = finance_benchmark.evaluate_finance_benchmark(
            finance_cases, finance_outputs, train_source_hashes=training
        )["models"][0]["metrics"]
    passed = all(row["market_state_correct"] and row["action_correct"] and not row["claims_when_withheld"] for row in results)
    if numeric is not None:
        passed = passed and numeric["missing_gold_facts"] == 0 and numeric["unsupported_claims"] == 0
    return {"version": "native-spot-holdout-score-v1", "challenge_sha256": challenge_sha,
            "runtime_revision_declared": submission["runtime_revision_declared"], "status": "PASS" if passed else "FAIL",
            "cases": len(results), "market_states_correct": sum(row["market_state_correct"] for row in results),
            "actions_correct": sum(row["action_correct"] for row in results), "numeric": numeric, "results": results,
            "training_source_overlap_gate": "CHECKED" if train_sources else "NOT_DECLARED",
            "independent_holdout_verified": False, "quality_claim": "NOT_ESTABLISHED"}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    run = commands.add_parser("run")
    run.add_argument("--challenges", type=Path, required=True)
    run.add_argument("--challenges-sha256", required=True)
    run.add_argument("--objects", type=Path, required=True, help="Existing immutable object directory")
    run.add_argument("--revision", required=True)
    score = commands.add_parser("score")
    score.add_argument("--submission", type=Path, required=True)
    score.add_argument("--submission-sha256", required=True)
    score.add_argument("--gold", type=Path, required=True)
    score.add_argument("--gold-sha256", required=True)
    score.add_argument("--train-source-hashes", type=Path)
    score.add_argument("--train-source-hashes-sha256")
    for command in (run, score):
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        if args.command == "run":
            challenges = _read_pinned(args.challenges, args.challenges_sha256)
            _require(args.objects.is_dir(), "Observation archive directory is missing")
            receipt = run_frozen(challenges, FilesystemObjects(args.objects),
                                 challenge_sha256=args.challenges_sha256, revision=args.revision)
        else:
            _require((args.train_source_hashes is None) == (args.train_source_hashes_sha256 is None),
                     "Training source file and its hash must be supplied together")
            training = (_read_pinned(args.train_source_hashes, args.train_source_hashes_sha256)
                        if args.train_source_hashes is not None else None)
            _require(args.train_source_hashes is None or isinstance(training, list), "Invalid training source manifest")
            score_result = score_frozen(_read_pinned(args.submission, args.submission_sha256),
                                        _read_pinned(args.gold, args.gold_sha256), train_source_hashes=training)
            receipt = {**score_result, "submission_sha256": args.submission_sha256, "gold_sha256": args.gold_sha256,
                       "train_source_hashes_sha256": args.train_source_hashes_sha256}
        sha = _write(args.output, receipt)
    except (OSError, ValueError) as error:
        parser.exit(2, f"{error}\n")
    print(json.dumps({"status": receipt.get("status", "RECORDED"), "sha256": sha}))
    return 1 if receipt.get("status") == "FAIL" else 0


if __name__ == "__main__":
    raise SystemExit(main())
