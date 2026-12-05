"""Descriptive closed-bar regime, not a calibrated predictor or liquidity model."""
import math
from statistics import stdev

VERSION = "closed-bar-regime-v1"
STEP = 3600000
MAX_TIME = 4102444800000


def finite_number(value):
    try:
        return type(value) in (int, float) and math.isfinite(value)
    except OverflowError:
        return False


def evaluate(bars, evidence_id):
    if not isinstance(evidence_id, str) or len(evidence_id) != 64 or any(c not in "0123456789abcdef" for c in evidence_id):
        raise ValueError("invalid evidence identity")
    if not isinstance(bars, (list, tuple)) or not 49 <= len(bars) <= 100:
        raise ValueError("need at least 49 closed hourly bars")
    for i, row in enumerate(bars):
        if not isinstance(row, (list, tuple)) or len(row) != 7:
            raise ValueError("invalid closed bar shape")
        start, end, op, hi, lo, close, volume = row
        if (type(start) is not int or type(end) is not int or start % STEP or end != start + STEP
                or not 10**12 <= start < end <= MAX_TIME
                or (i and start != bars[i-1][1])
                or any(not finite_number(v) for v in row[2:])
                or not 0 < lo <= min(op, close) <= max(op, close) <= hi or volume < 0):
            raise ValueError("invalid closed bar")
    closes = [math.log(row[5]) for row in bars[-49:]]
    changes = [b-a for a,b in zip(closes, closes[1:])]
    prior, recent = changes[:24], changes[24:]
    path = math.fsum(abs(v) for v in recent)
    net = closes[-1]-closes[24]
    efficiency = min(1.0, abs(net)/path) if path else 0.0
    trend = ("FLAT" if not path else "TREND_UP" if efficiency >= .6 and net > 0 else
             "TREND_DOWN" if efficiency >= .6 and net < 0 else "RANGE_LIKE" if efficiency <= .25 else "MIXED")
    prev_vol, cur_vol = stdev(prior)*100, stdev(recent)*100
    ratio = cur_vol/prev_vol if prev_vol > 1e-12 else None
    vol_state = ("BASELINE_ZERO" if ratio is None else "EXPANDING" if ratio >= 1.5 else
                 "CONTRACTING" if ratio <= 2/3 else "COMPARABLE")
    prev, cur = bars[-48:-24], bars[-24:]
    prev_hi, prev_lo = max(b[3] for b in prev), min(b[4] for b in prev)
    hi, lo = max(b[3] for b in cur), min(b[4] for b in cur)
    structure = ("HIGHER_HIGH_HIGHER_LOW" if hi > prev_hi and lo > prev_lo else
                 "LOWER_HIGH_LOWER_LOW" if hi < prev_hi and lo < prev_lo else
                 "INSIDE_OR_EQUAL" if hi <= prev_hi and lo >= prev_lo else
                 "OUTSIDE" if hi > prev_hi and lo < prev_lo else "MIXED")
    try:
        old_volume, volume = math.fsum(b[6] for b in prev), math.fsum(b[6] for b in cur)
    except OverflowError as exc:
        raise ValueError("nonfinite aggregate volume") from exc
    volume_ratio = volume/old_volume if old_volume > 0 else None
    if any(not math.isfinite(v) for v in (efficiency,prev_vol,cur_vol,old_volume,volume)) or any(v is not None and not math.isfinite(v) for v in (ratio,volume_ratio)):
        raise ValueError("nonfinite regime metric")
    return {"version": VERSION, "evidence_id": evidence_id, "observed_ms": bars[-1][1],
            "trend": trend, "structure": structure, "efficiency_24h": efficiency,
            "volatility_state": vol_state, "volatility_ratio": ratio,
            "current_hourly_vol_pct": cur_vol, "previous_hourly_vol_pct": prev_vol,
            "base_volume_24h": volume, "previous_base_volume_24h": old_volume,
            "relative_base_volume": volume_ratio, "liquidity_status": "NOT_MEASURED",
            "decision": "WAIT", "grants_execution_authority": False}
