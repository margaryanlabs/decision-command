"""Versioned, read-only Chart -> Genesis research handoff.

Chart identity is a requested scope, never source evidence. Independent
reference context is explicit and cannot supply chart levels or execution.
"""
from __future__ import annotations
import os
import re
import math
from . import market_brief as mb, contextual_agent as agent

VERSION="chart-intelligence-v1"
SYMBOLS={"BTC":"BTCUSDT","ETH":"ETHUSDT","SOL":"SOLUSDT"}


def enabled():
    return os.getenv("VETO_AI_CHART_INTEGRATION_ENABLED")=="true"


def admission(request, now):
    if request["version"]!=VERSION or request["replay"] or request["intent"] not in ("EXACT","REFERENCE"):
        return "UNSUPPORTED_CONTEXT",None
    t=request["anchor_close_ms"]
    # Never evaluate future or old chart snapshots as live context.
    if type(t) is not int or not 10**12<=t<=now or now-t>=2*mb.STEP:
        return "STALE_OR_FUTURE_ANCHOR",None
    symbol=SYMBOLS.get(request["base"])
    if symbol is None:
        return "UNSUPPORTED_CONTEXT",None
    if request["intent"]=="REFERENCE":
        # Only recognized native crypto instrument identities, never HIP-3,
        # arbitrary aliases, equity tokens or an unverified base mapping.
        venue,market,quote,inst=(request[k] for k in ("venue","market_type","quote","instrument"))
        b=request["base"]
        recognized=((venue=="hyperliquid" and market=="perp" and quote=="USD" and inst==b)
                    or (venue=="binance" and market in ("spot","perp") and quote=="USDT" and inst==symbol)
                    or (venue=="binance_us" and market=="spot" and quote=="USDT" and inst==symbol))
        return ("REFERENCE_ONLY",symbol) if recognized else ("UNSUPPORTED_CONTEXT",None)
    if (request["venue"],request["market_type"],request["quote"],request["instrument"],request["timeframe"])!=(
        "binance_us","spot","USDT",symbol,"1h"):
        return "SOURCE_SCOPE_MISMATCH",None
    if t%mb.STEP:
        return "ANCHOR_ALIGNMENT_MISMATCH",None
    return "EXACT",symbol


def build(request,now,read):
    status,symbol=admission(request,now)
    result={"version":VERSION,"status":status,"request_id":request["request_id"],
            "requested_scope":{k:request[k] for k in ("venue","market_type","instrument","base","quote","timeframe","anchor_close_ms","intent")},
            "as_of_ms":now,"decision":"WAIT","grants_execution_authority":False,
            "can_create_watch":False,"can_overlay":False,"evidence":None}
    if symbol is None:
        return result
    try:
        observation=read(symbol,now)
    except Exception:
        return {**result,"status":"EVIDENCE_UNAVAILABLE"}
    if observation is None:
        return {**result,"status":"NO_VERIFIED_OBSERVATION"}
    try:
        return project(request,now,status,symbol,result,observation)
    except (KeyError,TypeError,ValueError,ArithmeticError,AttributeError):
        return {**result,"status":"EVIDENCE_UNAVAILABLE"}


def project(request,now,status,symbol,result,observation):
    b=observation["brief"]
    e=b["evidence"]
    stamps=(e["observation_time_ms"],e["ingestion_time_ms"],observation["available_ms"])
    if (b["context"]!=mb.scope(symbol) or observation["fresh"] is not True or
        any(type(t) is not int for t in stamps) or
        not 10**12<=stamps[0]<=stamps[1]<=stamps[2]<=now or
        stamps[0]%mb.STEP or now-stamps[0]>=2*mb.STEP or
        e["observation_time_ms"]>request["anchor_close_ms"]):
        return {**result,"status":"EVIDENCE_SCOPE_OR_TIME_MISMATCH"}
    evidence={"scope":b["context"],"id":e["id"],"artifact_id":observation["artifact_id"],
              "observed_ms":e["observation_time_ms"],"available_ms":observation["available_ms"]}
    if any(not isinstance(h,str) or not re.fullmatch(r"[a-f0-9]{64}",h)
           for h in (e["id"],observation["artifact_id"])):
        raise ValueError("invalid evidence identity")
    facts=b["facts"]
    if (not isinstance(facts,dict) or b["timeframe_alignment"] not in ("ALIGNED","CONFLICT")
        or any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v)
               for v in facts.values())
        or facts["close"]<=0):
        raise ValueError("invalid projected market facts")
    if status=="REFERENCE_ONLY":
        # No raw prices, levels, or conditions in cross-source reference.
        return {**result,"evidence":evidence,"reference":{"return_1h_pct":facts["return_1h_pct"],
                 "return_24h_pct":facts["return_24h_pct"],"alignment":b["timeframe_alignment"]},
                "limitations":["independent Binance.US spot reference; not the selected chart",
                               "no price overlays, execution, or scenario admission"]}
    if e["observation_time_ms"]!=request["anchor_close_ms"]:
        return {**result,"status":"ANCHOR_MISMATCH"}
    m=b.get("financial_memory")
    memory=({"active_count":len(m["active"]),"resolved_now":m["counts_now"],
             "missing_hours":m["missing_hourly_observations"]} if m and m.get("current_evidence_id")==e["id"] else None)
    return {**result,"status":"EXACT_CONTEXT","evidence":evidence,
            "market":{"facts":facts,"alignment":b["timeframe_alignment"]},
            "hypothesis":b["hypothesis"],"memory":memory,
            "limitations":["research context, not a trading signal",
                           "chart data itself has not been independently verified",
                           "no automatic overlay or watch creation"]}
