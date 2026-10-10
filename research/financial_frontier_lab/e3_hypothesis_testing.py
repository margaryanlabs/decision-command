"""E3.8 frozen, offline hypothesis-test primitives.

Designed for predeclared chronological, non-overlapping test data.
No training, tuning, auto-discovery, financial advice or trading authority.
"""
import math
from datetime import datetime


class HypothesisError(ValueError):
    pass


def _utc_timestamp(value):
    if not isinstance(value, str):
        raise HypothesisError("timestamp must be a string")
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HypothesisError("invalid timestamp") from exc
    if parsed.tzinfo is None or parsed.utcoffset().total_seconds() != 0:
        raise HypothesisError("timestamp must be UTC")
    return parsed


def label_forward_absolute_move(rows, *, horizon, threshold):
    """Create NON-overlapping forward mid-price movement labels.

    Rows: timestamp_utc, mid, imbalance, spread_bps. Samples are anchored
    every `horizon` observations. Event: abs(future/current-1) >= threshold.
    This avoids overlapping target windows but does not itself solve leakage,
    autocorrelation, selection bias, or transaction costs.
    """
    if type(horizon) is not int or horizon < 1:
        raise HypothesisError("horizon must be positive integer")
    if not isinstance(threshold, (int, float)) or isinstance(threshold, bool) or not math.isfinite(threshold) or threshold <= 0:
        raise HypothesisError("threshold must be positive finite number")
    parsed = []
    previous = None
    for row in rows:
        if not isinstance(row, dict):
            raise HypothesisError("row must be object")
        stamp = _utc_timestamp(row.get("timestamp_utc"))
        if previous is not None and stamp <= previous:
            raise HypothesisError("timestamps must strictly increase")
        previous = stamp
        try:
            mid = float(row["mid"])
            imbalance = float(row["imbalance"])
            spread = float(row["spread_bps"])
        except (KeyError, TypeError, ValueError, OverflowError) as exc:
            raise HypothesisError("missing/invalid numeric feature") from exc
        if (not all(map(math.isfinite, (mid, imbalance, spread)))
                or mid <= 0 or not -1 <= imbalance <= 1 or spread < 0):
            raise HypothesisError("invalid feature range")
        parsed.append((stamp, mid, imbalance, spread))
    labeled = []
    for index in range(0, len(parsed) - horizon, horizon):
        start, end = parsed[index], parsed[index + horizon]
        absolute_return = abs(end[1] / start[1] - 1)
        labeled.append({
            "start_utc": start[0].isoformat(),
            "end_utc": end[0].isoformat(),
            "imbalance": start[2],
            "spread_bps": start[3],
            "absolute_return": absolute_return,
            "event": int(absolute_return >= threshold),
        })
    return labeled


def fixed_threshold_evaluation(labeled, *, imbalance_cutoff):
    """Compare predeclared |imbalance| flag with event rate; descriptive only."""
    if not isinstance(imbalance_cutoff, (int, float)) or isinstance(imbalance_cutoff, bool) or not math.isfinite(imbalance_cutoff) or not 0 <= imbalance_cutoff <= 1:
        raise HypothesisError("invalid cutoff")
    if not labeled:
        raise HypothesisError("no labeled observations")
    flagged = [x for x in labeled if abs(x["imbalance"]) >= imbalance_cutoff]
    other = [x for x in labeled if abs(x["imbalance"]) < imbalance_cutoff]
    if not flagged or not other:
        raise HypothesisError("both groups must have observations")
    return {
        "status": "DESCRIPTIVE_ONLY_NOT_SIGNIFICANCE_OR_ALPHA",
        "n": len(labeled),
        "flagged_n": len(flagged),
        "other_n": len(other),
        "flagged_event_rate": sum(x["event"] for x in flagged) / len(flagged),
        "other_event_rate": sum(x["event"] for x in other) / len(other),
        "scientific_discovery": False,
        "independent_oos_verified": False,
    }
