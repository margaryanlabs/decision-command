"""Visible synthetic regression gate for financial intelligence; not a blind benchmark."""
import argparse
from collections import Counter
from datetime import UTC, datetime
import hashlib
import json
import math
import os
from pathlib import Path
import re
from time import perf_counter
from unittest.mock import patch

from . import derivatives, cross_market, hypothesis_book, financial_reasoning, reasoning_context
from . import microstructure, liquidity, microstructure_context, microstructure_refresh

STEP = 3600000
END = 1800000000000 // STEP * STEP
NOW = END + 1000
SCOPE = {"instrument":"BTCUSDT","venue":"binance_us","market_type":"spot","quote":"USDT","timeframe":"1h"}


def check(ok):
    if not ok:
        raise AssertionError("benchmark invariant failed")


def rejects(fn):
    try:
        fn()
    except (ValueError, KeyError):
        return
    raise AssertionError("invalid evidence accepted")


def brief():
    e={**SCOPE,"observation_time_ms":END,"ingestion_time_ms":END+100,"quality":"VALIDATED_CLOSED_CONTIGUOUS"}
    return {"kind":"VETO_MARKET_BRIEF","version":"market-brief-v1","mode":"RULE_BASED","context":dict(SCOPE),
            "evidence":{**e,"id":hypothesis_book.digest(e)},"decision":"WAIT","timeframe_alignment":"CONFLICT",
            "facts":{"close":100,"range_low_24h":90,"range_high_24h":110,"return_1h_pct":1,"return_24h_pct":2,"last_complete_4h_return_pct":-1},
            "hypothesis":{"direction":"UP","status":"UNPROVEN","expires_ms":END+24*STEP,
                          "confirmation":{"metric":"closed_price","operator":">","threshold":110},
                          "invalidation":{"metric":"closed_price","operator":"<","threshold":90}}}


def derivative(source, t, value, eid):
    facts={"reported_open_interest":value,"unit":"PROVIDER_REPORTED_QUANTITY"} if source=="open_interest" else {"settled_funding_rate":value}
    return {"source":source,"scope":{"instrument":"BTCUSDT","venue":"binance","market":"usdm_perpetual","quote":"USDT"},
            "provider_time_ms":t,"captured_ms":t+1,"evidence_id":eid*64,"facts":facts,
            "decision":"WAIT","grants_execution_authority":False}


def oi():
    a=derivative("open_interest",END-60000,"80","a")
    b=derivative("open_interest",END,"100","b")
    r=derivatives.compare(a,b)
    check(float(r["metrics"]["change_pct"])==25 and float(r["metrics"]["change_quantity"])==20)
    a["facts"]["reported_open_interest"]="0"
    check(derivatives.compare(a,b)["metrics"]["change_pct"] is None)


def funding():
    r=derivatives.compare(derivative("funding",END-8*STEP,"-0.0002","a"),derivative("funding",END,"0.0001","b"))
    check(float(r["metrics"]["change_bps"])==3 and r["positioning_inference"] is False)


def derivative_scope():
    a=derivative("open_interest",END-60000,"100","a")
    b=derivative("open_interest",END,"120","b")
    b["scope"]["instrument"]="ETHUSDT"
    rejects(lambda:derivatives.compare(a,b))
    rejects(lambda:derivatives.compare(a,a))


def series(sign=1):
    return {END-(48-i)*STEP:100*math.exp(sign*(0.002*i+0.005*math.sin(i))) for i in range(49)}


def correlation():
    check(math.isclose(cross_market.metrics(series(),series(-1),END,48)["correlation"],-1,abs_tol=1e-12))
    check(cross_market.metrics(series(),{t:100 for t in series()},END,24)["correlation"] is None)


def cross_gap():
    s=series();del s[END-STEP]
    rejects(lambda:cross_market.metrics(s,series(),END,24))
    def row(eid,t):return {"observed_ms":END,"available_ms":t,"evidence_id":eid*64,"closes":series()}
    r=cross_market.build("BTCUSDT",END,NOW,{"BTCUSDT":row("a",END),"ETHUSDT":row("b",NOW+1)})
    check(r["status"]=="UNAVAILABLE" and not r["pairs"])


def observation(i,price=100):
    return {"scope":dict(SCOPE),"observed_ms":END+i*STEP,"available_ms":END+i*STEP+100,"close":price,"evidence_id":f"{i:064x}"}


def path(rows,published=END+200):
    return hypothesis_book.evaluate_path(hypothesis_book.build(brief()),rows,published_ms=published,as_of_ms=END+26*STEP)


def first_exit():
    check(path([observation(1,111),observation(2,89)])["winner"]=="UP_FIRST")
    check(path([observation(1,89),observation(2,111)])["winner"]=="DOWN_FIRST")


def no_exit():
    check(path([observation(i,90 if i%2 else 110) for i in range(1,25)])["winner"]=="NO_EXIT")
    check(path([observation(i) for i in range(1,24)])["state"]=="INCONCLUSIVE_GAP")


def publication():
    check(path([observation(2,111)])["state"]=="INCONCLUSIVE_GAP")
    check(path([observation(1,111)],END+STEP)["state"]=="INCONCLUSIVE_GAP")


def tamper():
    b=brief();b["evidence"]["ingestion_time_ms"]+=1
    rejects(lambda:hypothesis_book.build(b))


def reasoning():
    r=financial_reasoning.synthesize(brief(),NOW)
    check(r["conclusion"]=="DIRECTION_CONFLICT" and r["contradictions"]==["FOUR_HOUR_VS_DAILY"])
    check(r["independent_directional_sources"]==1 and r["probability"] is None and r["expected_value"] is None)
    rejects(lambda:financial_reasoning.synthesize(brief(),END+2*STEP))


def missing_context():
    b=brief();r=financial_reasoning.synthesize(b,NOW)
    check(reasoning_context.inventory(b,r)==[] and r["evidence_sufficiency"]=="DESCRIPTIVE_ONLY")
    check(r["decision"]=="WAIT" and r["grants_execution_authority"] is False)


class Store:
    def __init__(self):
        self.data={}
    def put(self, raw):
        key=microstructure.digest(raw)
        self.data[key]=raw
        return key
    def get(self, key, *, max_bytes):
        raw=self.data[key]
        if len(raw)>max_bytes:
            raise ValueError("oversized")
        return raw


def raw_receipt(store, source, data, requested=END):
    raw=microstructure.canonical(data)
    store.put(raw)
    receipt=microstructure.project(source,"BTCUSDT",raw,requested,requested+100)
    return raw,receipt,store.put(microstructure.canonical(receipt))


def raw_depth():
    return {"lastUpdateId":1,"bids":[["99.99","2"],["99.5","1"],["98","1"]],
            "asks":[["100.01","1"],["100.5","1"],["102","1"]]}


def depth_replay():
    store=Store()
    raw,r,key=raw_receipt(store,"depth",raw_depth())
    out=microstructure_context.read(store,key,"depth","BTCUSDT",NOW)
    check(float(r["facts"]["spread_bps"])==2 and out["liquidity"]["evidence_id"]==r["evidence_id"])
    rows=out["liquidity"]["rows"]
    check(len(rows)==6 and all(not x["complete"] and x["average_price"] is None for x in rows if x["target_quote_usdt"]==10000))
    check(all(x["complete"] and float(x["observed_quote_usdt"])==100 for x in rows if x["target_quote_usdt"]==100))
    check(microstructure_context.read(store,key,"depth","BTCUSDT",END+15001) is None)
    r["facts"]["spread_bps"]="0"
    r["evidence_id"]=microstructure.digest(microstructure.canonical({k:v for k,v in r.items() if k!="evidence_id"}))
    altered=store.put(microstructure.canonical(r))
    rejects(lambda:microstructure_context.read(store,altered,"depth","BTCUSDT",NOW))
    rejects(lambda:liquidity.analyze(raw,r))


def invalid_book():
    data=raw_depth();data["bids"]=[["100.01","1"]]
    rejects(lambda:microstructure.project("depth","BTCUSDT",microstructure.canonical(data),END,END+100))


def raw_oi_history():
    store=Store()
    _,prior,pin=raw_receipt(store,"open_interest",{"symbol":"BTCUSDT","time":END-120000,"openInterest":"80"},END-120000)
    _,current,key=raw_receipt(store,"open_interest",{"symbol":"BTCUSDT","time":END,"openInterest":"100"})
    flags={"VETO_USDM_CONTEXT_SOURCE_APPROVED":"true","VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_ARTIFACT_ID":key,
           "VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_PREVIOUS_ARTIFACT_ID":pin}
    with patch.dict(os.environ,flags,clear=True):
        r=microstructure_context.configured("BTCUSDT",NOW,store)["facts"]["open_interest"]
        check(float(r["derivatives_delta"]["metrics"]["change_pct"])==25)
        check(r["derivatives_delta"]["previous_evidence_id"]==prior["evidence_id"] and r["evidence_id"]==current["evidence_id"])
        with patch.dict(os.environ,{"VETO_MICROSTRUCTURE_BTCUSDT_OPEN_INTEREST_PREVIOUS_ARTIFACT_ID":key}):
            check("derivatives_delta" not in microstructure_context.configured("BTCUSDT",NOW,store)["facts"]["open_interest"])


def refresh_replay():
    raw,r,_=raw_receipt(Store(),"depth",raw_depth())
    def capture(client,source,symbol,clock):
        return r,raw
    flags={"VETO_MICROSTRUCTURE_ON_DEMAND_APPROVED":"true","VETO_SPOT_DEPTH_SOURCE_APPROVED":"true"}
    with patch.dict(os.environ,flags,clear=True):
        out=microstructure_refresh.refresh("depth","BTCUSDT",None,capture=capture,project=microstructure.project,clock=lambda:NOW,liquidity=liquidity.analyze)
        check(out["facts"]["depth"]["liquidity"]["evidence_id"]==r["evidence_id"] and not out["persisted"])
        times=iter([NOW,END+15001])
        rejects(lambda:microstructure_refresh.refresh("depth","BTCUSDT",None,capture=capture,project=microstructure.project,clock=lambda:next(times),liquidity=liquidity.analyze))


CASES=(
    ("RAW_DEPTH_LIQUIDITY_REPLAY","EVIDENCE",depth_replay),
    ("CROSSED_BOOK_REJECTION","DATA_QUALITY",invalid_book),
    ("RAW_OI_HISTORICAL_REPLAY","EVIDENCE",raw_oi_history),
    ("REFRESH_REPLAY_EXPIRY","POINT_IN_TIME",refresh_replay),
    ("OI_CHANGE_AND_ZERO_BASE","NUMERICS",oi),
    ("SIGNED_FUNDING_BPS","NUMERICS",funding),
    ("DERIVATIVES_SCOPE","EVIDENCE",derivative_scope),
    ("CORRELATION_AND_ZERO_VARIANCE","NUMERICS",correlation),
    ("CROSS_MARKET_GAP_AND_FUTURE","POINT_IN_TIME",cross_gap),
    ("FIRST_EXIT_ORDER","HYPOTHESIS",first_exit),
    ("NO_EXIT_FULL_COVERAGE","HYPOTHESIS",no_exit),
    ("PUBLICATION_AND_GAPS","POINT_IN_TIME",publication),
    ("BOOK_TAMPER","EVIDENCE",tamper),
    ("CONFLICT_AND_NO_FAKE_PROBABILITY","REASONING",reasoning),
    ("MISSING_CONTEXT_ABSTENTION","ABSTENTION",missing_context),
)


def run(revision):
    if not isinstance(revision,str) or not re.fullmatch(r"[a-f0-9]{40}",revision):
        raise ValueError("declared source revision required")
    results=[]
    for identifier,category,fn in CASES:
        start=perf_counter();error=None
        try:
            fn()
        except Exception as exc:
            error=type(exc).__name__
        results.append({"case_id":identifier,"category":category,"passed":error is None,"failure_type":error,
                        "local_elapsed_ms":round((perf_counter()-start)*1000,3)})
    counts=Counter(r["category"] for r in results)
    categories={k:{"cases":n,"passed":sum(r["passed"] for r in results if r["category"]==k)} for k,n in sorted(counts.items())}
    passed=sum(r["passed"] for r in results)
    return {"version":"intelligence-regression-v2","source_commit_declared":revision,"created_at":datetime.now(UTC).isoformat(),
            "suite_sha256":hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),"fixture_kind":"SYNTHETIC_VISIBLE_REGRESSION",
            "cases":len(results),"passed":passed,"failed":len(results)-passed,"status":"PASS" if passed==len(results) else "FAIL",
            "categories":categories,"results":results,"independent_holdout_verified":False,"quality_claim":"NOT_ESTABLISHED",
            "live_provider_calls":0,"paid_model_calls":0,"training_runs":0,"production_latency_ms":None,"production_cost_usd":None,
            "grants_execution_authority":False}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--revision",required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    result=run(args.revision)
    with args.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,sort_keys=True,indent=2,allow_nan=False)
        f.write("\n")
    print(f"{result['passed']}/{result['cases']} {result['status']}")
    return 0 if result["status"]=="PASS" else 1


if __name__=="__main__":
    raise SystemExit(main())
