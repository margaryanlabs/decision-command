"""Historical scenario review over existing fixed cohorts, not trading results."""
from . import hypothesis_cohort as hc
from .hypothesis_book import digest, identity

VERSION = "blind-spot-history-v1"


def summarize(receipt, symbol, cutoff, days=7):
    """Internal projection only; caller must use the trusted cohort loader."""
    expected = hc.plan(symbol, cutoff, days)
    unavailable = {"version": VERSION, "state": "UNAVAILABLE", "scheduled_cases": days,
                   "resolved_directional": None, "scenario_mismatches": None,
                   "decision": "WAIT", "grants_execution_authority": False}
    try:
        if (receipt.get("version") != "hypothesis-cohort-review-v1" or receipt["plan"] != expected
                or receipt["plan_hash"] != digest(expected) or receipt["results_hash"] != digest(receipt["results"])
                or receipt["decision"] != "WAIT" or receipt["grants_execution_authority"] is not False
                or receipt["predictive_skill"] != "NOT_ESTABLISHED" or receipt["training_performed"] is not False
                or type(receipt["scheduled_cases"]) is not int or receipt["scheduled_cases"] != days
                or not isinstance(receipt["results"], list) or len(receipt["results"]) != days):
            return unavailable
        counts = dict.fromkeys(hc.STATES, 0)
        mismatches, matches, controls = [], 0, 0
        for case, row in zip(expected["cases"], receipt["results"]):
            if any(row[k] != v for k, v in case.items()) or row["state"] not in counts:
                return unavailable
            state = row["state"]
            counts[state] += 1
            if state != "RESOLVED_DIRECTIONAL":
                continue
            replay = row["replay"]
            preferred, winner = replay["preferred_scenario"], replay["winner"]
            path = replay["path_evidence_ids"]
            if (replay["version"] != "hypothesis-replay-receipt-v1" or replay["outcome_state"] != "RESOLVED"
                    or replay["decision"] != "WAIT" or replay["grants_execution_authority"] is not False
                    or replay["as_of_ms"] != case["cutoff_ms"] or type(replay["published_ms"]) is not int
                    or not case["origin_ms"] <= replay["published_ms"] < case["origin_ms"] + hc.STEP
                    or preferred not in ("UP_FIRST", "DOWN_FIRST") or winner not in ("UP_FIRST", "DOWN_FIRST", "NO_EXIT")
                    or replay["preferred_match"] is not (winner == preferred)
                    or replay["fixed_control_match"] is not (winner == "NO_EXIT")
                    or not identity(replay["origin_evidence_id"]) or not identity(replay["book_id"])
                    or not identity(replay["path_fingerprint"]) or not isinstance(path, list)
                    or not 1 <= len(path) <= 24 or any(not identity(x) for x in path)
                    or len(set(path)) != len(path) or replay["origin_evidence_id"] in path
                    or replay["path_rows_read"] != len(path)):
                return unavailable
            controls += winner == "NO_EXIT"
            matches += winner == preferred
            if winner != preferred:
                mismatches.append({"origin_ms": case["origin_ms"], "preferred": preferred, "observed": winner,
                                   "book_id": replay["book_id"], "path_fingerprint": replay["path_fingerprint"]})
        paired = counts["RESOLVED_DIRECTIONAL"]
        if (counts != receipt["counts"] or paired != receipt["paired_cases"]
                or matches != receipt["preferred_matches"] or controls != receipt["fixed_control_matches"]):
            return unavailable
        return {"version": VERSION, "state": "DESCRIPTIVE_ONLY" if paired else "NOT_SCORED",
                "scheduled_cases": days, "resolved_directional": paired, "counts": counts,
                "scenario_mismatches": mismatches, "preferred_matches": matches,
                "cohort_results_hash": receipt["results_hash"], "predictive_skill": "NOT_ESTABLISHED",
                "limitations": ["Fixed daily cohort, not a matched analogue search.",
                                "Mismatch of first-exit preference is not realized loss or strategy failure."],
                "decision": "WAIT", "grants_execution_authority": False}
    except (AttributeError, KeyError, TypeError, ValueError, ArithmeticError):
        return unavailable


def configured(session, actor, symbol, cutoff, days=7):
    """Server-owned session and principal only; no client receipt or new DB query."""
    hc.plan(symbol, cutoff, days)
    try:
        receipt = hc.configured(session, actor, symbol, cutoff, days)
    except Exception:
        receipt = {}
    return summarize(receipt, symbol, cutoff, days)
