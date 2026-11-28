"""Descriptive synchronized spot relationships, never causal or execution signals."""
import math
from statistics import mean

STEP = 3600000
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
WINDOWS = (24, 48)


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
