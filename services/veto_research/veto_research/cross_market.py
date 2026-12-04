"""Descriptive synchronized spot relationships, never causal or execution signals."""
import math
import re
from statistics import mean
from typing import NamedTuple

STEP = 3600000
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
WINDOWS = (24, 48)

_ASSETS = {alias: symbol for symbol in SYMBOLS for alias in (symbol.casefold(), symbol[:-4].casefold())}
_CORRELATION_QUERY = re.compile(
    r"(?:(?:what is(?: the)?|show(?: me)?(?: the)?|compare|покажи(?:те)?|какая)\s+)?"
    r"(?:correlation|корреляци[яю])\b", re.IGNORECASE,
)
_CORRELATION_SCOPE = re.compile(
    r"\s+(?:(?:between|между)\s+)?(?P<left>[\w./-]+)\s+(?:and|with|и|с)\s+(?P<right>[\w./-]+)"
    r"|\s+(?:with|с)\s+(?P<peer>[\w./-]+)", re.IGNORECASE,
)
_CORRELATION_WINDOW = re.compile(
    r"(?:\s+(?:(?:over|for|за)\s+)?(?:(?:the last|last|последние)\s+)?"
    r"(?P<hours>[0-9]{1,4})\s*(?:h|hours?|ч|час(?:а|ов)?))?",
    re.IGNORECASE,
)


class CorrelationRequest(NamedTuple):
    peer: str | None = None
    hours: int | None = None
    reason: str | None = None


def correlation_request(question, anchor):
    """Return the explicit pair and hourly window, or a reason to ask for clarification."""
    text = question.strip().rstrip(".!?").strip()
    intent = _CORRELATION_QUERY.match(text)
    if not intent or intent.end() == len(text):
        return None
    scope = _CORRELATION_SCOPE.match(text, intent.end())
    window = _CORRELATION_WINDOW.fullmatch(text, scope.end()) if scope else None
    if not window:
        return CorrelationRequest(reason="UNRECOGNIZED_SCOPE")
    hours = int(window["hours"]) if window["hours"] else WINDOWS[0]
    if hours not in WINDOWS:
        return CorrelationRequest(reason="UNSUPPORTED_WINDOW")
    named = [value for value in scope.groupdict().values() if value is not None]
    symbols = {_ASSETS.get(value.casefold()) for value in named}
    if None in symbols or len(symbols) != len(named):
        return CorrelationRequest(reason="UNSUPPORTED_PAIR")
    if len(symbols) == 2 and anchor not in symbols:
        return CorrelationRequest(reason="ANCHOR_MISMATCH")
    peers = symbols - {anchor}
    if len(peers) != 1:
        return CorrelationRequest(reason="UNSUPPORTED_PAIR")
    return CorrelationRequest(peer=peers.pop(), hours=hours)


def metrics(left, right, end, hours):
    if hours not in WINDOWS or type(end) is not int or end % STEP:
        raise ValueError("invalid window")
    times = range(end-hours*STEP, end+1, STEP)
    a, b = ([series[t] for t in times] for series in (left, right))
    if any(type(x) not in (int, float) or not math.isfinite(x) or x <= 0 for x in a+b):
        raise ValueError("invalid close")
    ar, br = ([math.log(y)-math.log(x) for x,y in zip(s,s[1:])] for s in (a,b))
    am,bm=mean(ar),mean(br)
    ac,bc=([x-m for x in seq] for seq,m in ((ar,am),(br,bm)))
    av,bv=(math.fsum(x*x for x in seq) for seq in (ac,bc))
    corr=None if min(av,bv)<=1e-24 else max(-1.0,min(1.0,math.fsum(x*y for x,y in zip(ac,bc))/math.sqrt(av*bv)))
    ra,rb=(100*(s[-1]/s[0]-1) for s in (a,b))
    if not all(math.isfinite(x) for x in (ra,rb,ra-rb)):
        raise ValueError("nonfinite return")
    return {"hours":hours,"samples":hours,"start_ms":end-hours*STEP,"end_ms":end,
            "left_return_pct":ra,"right_return_pct":rb,"relative_return_pp":ra-rb,"correlation":corr,
            "direction_agreement":sum((x>0 and y>0) or (x<0 and y<0) or (x==0 and y==0) for x,y in zip(ar,br))/hours}


def build(anchor, end, cutoff, series):
    if anchor not in SYMBOLS or type(end) is not int or type(cutoff) is not int or end%STEP or not 0<=cutoff-end<2*STEP:
        raise ValueError("invalid cutoff or anchor")
    pairs=[]
    missing={}
    for peer in SYMBOLS:
        if peer==anchor:
            continue
        try:
            left,right=series[anchor],series[peer]
            if any(x["observed_ms"]!=end or not end<=x["available_ms"]<=cutoff for x in (left,right)):
                raise ValueError("unsynchronized observation")
            if left["evidence_id"]==right["evidence_id"]:
                raise ValueError("duplicate evidence")
            rows=[metrics(left["closes"],right["closes"],end,h) for h in WINDOWS]
            pairs.append({"left":anchor,"right":peer,"left_evidence_id":left["evidence_id"],
                          "right_evidence_id":right["evidence_id"],"left_available_ms":left["available_ms"],
                          "right_available_ms":right["available_ms"],"windows":rows})
        except (KeyError,ValueError,TypeError,ArithmeticError):
            missing[peer]="NO_SYNCHRONIZED_EVIDENCE"
    return {"version":"cross-market-v1","anchor":anchor,"observed_ms":end,"as_of_ms":cutoff,
            "venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h",
            "status":"READY" if len(pairs)==2 else "PARTIAL" if pairs else "UNAVAILABLE",
            "pairs":pairs,"missing":missing,"causal_attribution":False,"used_for_hypothesis":False,
            "grants_execution_authority":False,"decision":"WAIT"}
