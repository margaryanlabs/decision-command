"""Bounded candle presentation derived only from a replay-verified observation."""
import math
import re

STEP = 3600000
VERSION = "verified-candles-v1"
MAX_TIME = 4102444800000


def finite_number(value):
    try:
        return type(value) in (int, float) and math.isfinite(value)
    except OverflowError:
        return False


def validate(chart, evidence):
    if not isinstance(chart, dict) or set(chart) != {"version", "evidence_id", "observed_ms", "bars"}:
        raise ValueError("invalid candle envelope")
    if (chart["version"] != VERSION or chart["evidence_id"] != evidence["evidence_id"]
            or not isinstance(chart["evidence_id"],str) or not re.fullmatch(r"[a-f0-9]{64}",chart["evidence_id"])
            or type(chart["observed_ms"]) is not int or type(evidence["observed_ms"]) is not int
            or not 10**12 <= chart["observed_ms"] <= MAX_TIME
            or chart["observed_ms"] != evidence["observed_ms"]):
        raise ValueError("candle evidence mismatch")
    bars = chart["bars"]
    if not isinstance(bars,list) or not 24 <= len(bars) <= 64:
        raise ValueError("invalid candle count")
    for i, row in enumerate(bars):
        if not isinstance(row,list) or len(row)!=6:
            raise ValueError("invalid candle row")
        t,o,h,l,c,v=row
        if (type(t) is not int or t<10**12 or t%STEP or
                (i and t!=bars[i-1][0]+STEP) or
                any(not finite_number(x) for x in (o,h,l,c,v)) or
                min(o,h,l,c)<=0 or h>1e12 or l>min(o,c) or h<max(o,c) or v<0):
            raise ValueError("invalid candle values")
    f=evidence["facts"]
    if (any(not finite_number(f.get(k)) for k in ("close", "range_low_24h", "range_high_24h"))
            or bars[-1][0]+STEP!=chart["observed_ms"] or bars[-1][4]!=f["close"]
            or min(b[3] for b in bars[-24:])!=f["range_low_24h"]
            or max(b[2] for b in bars[-24:])!=f["range_high_24h"]):
        raise ValueError("candle facts mismatch")
    return chart


def project(bars, brief):
    e=brief["evidence"]
    chart={"version":VERSION,"evidence_id":e["id"],"observed_ms":e["observation_time_ms"],
           "bars":[[b[0],*b[2:7]] for b in bars[-64:]]}
    return validate(chart,{"evidence_id":e["id"],"observed_ms":e["observation_time_ms"],"facts":brief["facts"]})
