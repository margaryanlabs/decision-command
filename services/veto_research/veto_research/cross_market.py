"""Descriptive synchronized spot relationships, never causal or execution signals."""
import math
import re
from statistics import mean
from typing import NamedTuple

STEP = 3600000
MIN_TIME = 10**12
MAX_TIME = 4102444800000
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
WINDOWS = (24, 48)

_ASSETS = {alias: symbol for symbol in SYMBOLS for alias in (symbol.casefold(), symbol[:-4].casefold())}
_CORRELATION_QUERY = re.compile(
    r"(?:(?:what is(?: the)?|show(?: me)?(?: the)?|compare|покажи(?:те)?|какая)\s+)?"
    r"(?:correlation|корреляци[яю])\b", re.IGNORECASE,
)
_RETURN_QUERY = re.compile(
    r"(?:compare (?:the )?(?:relative )?(?:returns?|performance)|сравни(?:те)? (?:относительную )?доходность|"
    r"(?:(?:show(?: me)?(?: the)?|покажи(?:те)?)\s+)?"
    r"(?:relative (?:performance|returns?)|относительн(?:ая|ую) доходность))\b",
    re.IGNORECASE,
)
_PAIR_SCOPE = re.compile(
    r"\s+(?:(?:between|for|of|между)\s+)?(?P<left>[\w./-]+)\s+"
    r"(?:and|with|against|vs\.?|versus|и|с)\s+(?P<right>[\w./-]+)"
    r"|\s+(?:with|с)\s+(?P<peer>[\w./-]+)", re.IGNORECASE,
)
_PAIR_WINDOW = re.compile(
    r"(?:\s+(?:(?:over|for|за)\s+)?(?:(?:the last|last|последние)\s+)?"
    r"(?P<hours>[0-9]{1,4})\s*(?:h|hours?|ч|час(?:а|ов)?))?",
    re.IGNORECASE,
)


class ComparisonRequest(NamedTuple):
    metric: str
    peer: str | None = None
    hours: int | None = None
    reason: str | None = None


def _comparison_prefix(question):
    text = question.strip().rstrip(".!?").strip()
    metric = "correlation"
    intent = _CORRELATION_QUERY.match(text)
    if not intent:
        metric = "relative_performance"
        intent = _RETURN_QUERY.match(text)
    return text, metric, intent.end() if intent and intent.end() < len(text) else None


def explicit_comparison(question):
    return _comparison_prefix(question)[2] is not None


def comparison_request(question, anchor):
    """Return the explicit pair and hourly window, or a reason to ask for clarification."""
    text, metric, start = _comparison_prefix(question)
    if start is None:
        return None
    scope = _PAIR_SCOPE.match(text, start)
    window = _PAIR_WINDOW.fullmatch(text, scope.end()) if scope else None
    if not window:
        return ComparisonRequest(metric, reason="UNRECOGNIZED_SCOPE")
    hours = int(window["hours"]) if window["hours"] else WINDOWS[0]
    if hours not in WINDOWS:
        return ComparisonRequest(metric, reason="UNSUPPORTED_WINDOW")
    named = [value for value in scope.groupdict().values() if value is not None]
    symbols = {_ASSETS.get(value.casefold()) for value in named}
    if None in symbols or len(symbols) != len(named):
        return ComparisonRequest(metric, reason="UNSUPPORTED_PAIR")
    if len(symbols) == 2 and anchor not in symbols:
        return ComparisonRequest(metric, reason="ANCHOR_MISMATCH")
    peers = symbols - {anchor}
    if len(peers) != 1:
        return ComparisonRequest(metric, reason="UNSUPPORTED_PAIR")
    return ComparisonRequest(metric, peer=peers.pop(), hours=hours)


def _positive_finite(value):
    try:
        return type(value) in (int, float) and math.isfinite(value) and value > 0
    except OverflowError:
        return False


def metrics(left, right, end, hours):
    if (type(hours) is not int or hours not in WINDOWS or type(end) is not int or end % STEP
            or not MIN_TIME <= end-hours*STEP <= end <= MAX_TIME):
        raise ValueError("invalid window")
    times = range(end-hours*STEP, end+1, STEP)
    a, b = ([series[t] for t in times] for series in (left, right))
    if any(not _positive_finite(x) for x in a+b):
        raise ValueError("invalid close")
    ar, br = ([math.log(y)-math.log(x) for x,y in zip(s,s[1:])] for s in (a,b))
    am,bm=mean(ar),mean(br)
    ac,bc=([x-m for x in seq] for seq,m in ((ar,am),(br,bm)))
    av,bv=(math.fsum(x*x for x in seq) for seq in (ac,bc))
    corr=None if min(av,bv)<=1e-24 else max(-1.0,min(1.0,math.fsum(x*y for x,y in zip(ac,bc))/math.sqrt(av*bv)))
    ra,rb=(100*(s[-1]/s[0]-1) for s in (a,b))
    if not all(math.isfinite(x) for x in (ra,rb,ra-rb)) or min(ra,rb)<=-100:
        raise ValueError("invalid positive-price return")
    return {"hours":hours,"samples":hours,"start_ms":end-hours*STEP,"end_ms":end,
            "left_return_pct":ra,"right_return_pct":rb,"relative_return_pp":ra-rb,"correlation":corr,
            "direction_agreement":sum((x>0 and y>0) or (x<0 and y<0) or (x==0 and y==0) for x,y in zip(ar,br))/hours}


def build(anchor, end, cutoff, series):
    if (anchor not in SYMBOLS or type(end) is not int or type(cutoff) is not int or end%STEP
            or not MIN_TIME <= end-max(WINDOWS)*STEP <= end <= cutoff <= MAX_TIME
            or not 0<=cutoff-end<2*STEP):
        raise ValueError("invalid cutoff or anchor")
    pairs=[]
    missing={}
    for peer in SYMBOLS:
        if peer==anchor:
            continue
        try:
            left,right=series[anchor],series[peer]
            if any(type(x["observed_ms"]) is not int or type(x["available_ms"]) is not int
                   or x["observed_ms"]!=end or not end<=x["available_ms"]<=cutoff for x in (left,right)):
                raise ValueError("unsynchronized observation")
            if left["evidence_id"]==right["evidence_id"]:
                raise ValueError("duplicate evidence")
            rows=[metrics(left["closes"],right["closes"],end,h) for h in WINDOWS]
            pairs.append({"left":anchor,"right":peer,"left_evidence_id":left["evidence_id"],
                          "right_evidence_id":right["evidence_id"],"left_available_ms":left["available_ms"],
                          "right_available_ms":right["available_ms"],"windows":rows})
        except (KeyError,ValueError,TypeError,ArithmeticError):
            missing[peer]="NO_SYNCHRONIZED_EVIDENCE"
    # Distinct admitted peers cannot share one evidence identity. Quarantine
    # every conflicting pair; never select the first peer by iteration order.
    for pair in pairs[:]:
        if sum(p["right_evidence_id"]==pair["right_evidence_id"] for p in pairs)>1:
            missing[pair["right"]]="NO_SYNCHRONIZED_EVIDENCE"
    pairs=[pair for pair in pairs if pair["right"] not in missing]
    return {"version":"cross-market-v1","anchor":anchor,"observed_ms":end,"as_of_ms":cutoff,
            "venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h",
            "status":"READY" if len(pairs)==2 else "PARTIAL" if pairs else "UNAVAILABLE",
            "pairs":pairs,"missing":missing,"causal_attribution":False,"used_for_hypothesis":False,
            "grants_execution_authority":False,"decision":"WAIT"}
