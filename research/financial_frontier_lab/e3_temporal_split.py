"""E3.17 temporal holdout partition with explicit event-window embargo.

Split labels by target end time, not just feature start time. All samples
whose forward event windows cross the split boundary are discarded.
This does NOT attest that the test labels were unseen by the researcher.
"""
from datetime import datetime, timezone


class TemporalSplitError(ValueError):
    pass


def _utc(value):
    if not isinstance(value, str):
        raise TemporalSplitError("timestamp must be ISO UTC string")
    try:
        stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise TemporalSplitError("invalid timestamp") from exc
    if stamp.tzinfo is None or stamp.utcoffset() != timezone.utc.utcoffset(stamp):
        raise TemporalSplitError("timestamp must be UTC")
    return stamp


def embargoed_split(labeled, *, cutoff_utc, embargo_seconds=0):
    """Partition forward-labeled rows with no target window crossing cutoff.

    Training: event end <= cutoff - embargo.
    Evaluation: feature start >= cutoff + embargo.
    Crossing rows are excluded, never reassigned.
    """
    if not isinstance(labeled, (list, tuple)):
        raise TemporalSplitError("labeled must be a sequence")
    if (not isinstance(embargo_seconds, (int, float))
            or isinstance(embargo_seconds, bool)
            or not 0 <= embargo_seconds < float("inf")):
        raise TemporalSplitError("invalid embargo")
    cutoff = _utc(cutoff_utc)
    from datetime import timedelta
    try:
        gap = timedelta(seconds=embargo_seconds)
        lower, upper = cutoff - gap, cutoff + gap
    except (OverflowError, ValueError) as exc:
        raise TemporalSplitError("invalid embargo duration") from exc
    train, evaluation, excluded = [], [], []
    previous_start = None
    for row in labeled:
        if not isinstance(row, dict):
            raise TemporalSplitError("row must be object")
        start, end = _utc(row.get("start_utc")), _utc(row.get("end_utc"))
        if start >= end:
            raise TemporalSplitError("event window must be forward")
        if previous_start is not None and start <= previous_start:
            raise TemporalSplitError("rows must be strictly ordered by start")
        previous_start = start
        if end <= lower:
            train.append(row)
        elif start >= upper:
            evaluation.append(row)
        else:
            excluded.append(row)
    if not train or not evaluation:
        raise TemporalSplitError("nonempty train and evaluation required")
    return {"train": train, "evaluation": evaluation, "excluded": excluded,
            "cutoff_utc": cutoff.isoformat(), "embargo_seconds": embargo_seconds,
            "sealed_holdout_verified": False}
