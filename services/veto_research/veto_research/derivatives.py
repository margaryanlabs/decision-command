"""Compare two independently replay-verified derivatives receipts; no signals."""
from decimal import Decimal, localcontext

MAX_GAP_MS = {"open_interest": 3600000, "funding": 172800000}


def compare(previous, current):
    source = current["source"]
    if source not in MAX_GAP_MS or previous["source"] != source:
        raise ValueError("source mismatch")
    scope = current["scope"]
    if previous["scope"] != scope or scope.get("venue") != "binance" or scope.get("market") != "usdm_perpetual" or scope.get("quote") != "USDT":
        raise ValueError("scope mismatch")
    if any(r["decision"] != "WAIT" or r["grants_execution_authority"] is not False for r in (previous, current)):
        raise ValueError("authority mismatch")
    start, end = previous["provider_time_ms"], current["provider_time_ms"]
    if type(start) is not int or type(end) is not int or not 0 < end-start <= MAX_GAP_MS[source] or previous["captured_ms"] > current["captured_ms"] or previous["evidence_id"] == current["evidence_id"]:
        raise ValueError("comparison chronology")
    with localcontext() as ctx:
        ctx.prec = 64
        if source == "open_interest":
            if any(r["facts"]["unit"] != "PROVIDER_REPORTED_QUANTITY" for r in (previous, current)):
                raise ValueError("unit mismatch")
            key = "reported_open_interest"
        else:
            key = "settled_funding_rate"
        a, b = (Decimal(r["facts"][key]) for r in (previous, current))
        if not a.is_finite() or not b.is_finite() or (source == "open_interest" and min(a,b)<0) or (source == "funding" and max(abs(a),abs(b))>1):
            raise ValueError("invalid values")
        delta = b-a
        metrics = ({"previous_quantity":str(a), "current_quantity":str(b), "change_quantity":str(delta),
                    "change_pct":str(delta/a*100) if a else None, "unit":"PROVIDER_REPORTED_QUANTITY"}
                   if source == "open_interest" else
                   {"previous_settled_rate":str(a), "current_settled_rate":str(b), "change_bps":str(delta*10000)})
    return {"version":"derivatives-delta-v1", "source":source, "scope":scope,
            "previous_evidence_id":previous["evidence_id"], "current_evidence_id":current["evidence_id"],
            "previous_provider_ms":start, "current_provider_ms":end, "elapsed_ms":end-start,
            "metrics":metrics, "positioning_inference":False, "used_for_hypothesis":False,
            "grants_execution_authority":False, "decision":"WAIT"}
