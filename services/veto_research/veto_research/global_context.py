"""Official macro/fundamental context, separate from benchmark gold and trading.

Capture is explicit and bounded. Market Brief only reads an operator-pinned
immutable snapshot; it never fetches macro providers per candle or per user.
"""
from __future__ import annotations

import argparse
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
import json
import logging
import os
import re

from . import official_macro_evidence as macro, sec_pit_benchmark as sec
from .sec_annual_periods import comparable_annual_periods
from .market import canonical, digest
from .objects import configured_objects

VERSION = "global-context-v1"
DAY = 86_400_000
SOURCES = ("bls_cpi", "ecb_fx", "treasury_yields")
# Research policy, not official release-calendar SLA.
MAX_AGE = {"bls_cpi":(7,62), "ecb_fx":(2,7), "treasury_yields":(2,7),
           "sec_edgar":(30,550)}
METRICS = {"bls_cpi":"CPI_U_NSA_YOY", "ecb_fx":"EUR_USD_REFERENCE",
           "treasury_yields":"US_TREASURY_10Y_2Y", "sec_edgar":"SEC_ANNUAL_GROWTH"}
log = logging.getLogger("genesis.global_context")


def _timestamp(ms):
    if type(ms) is not int or not 1_400_000_000_000 <= ms <= 4_102_444_800_000:
        raise ValueError("invalid capture or analysis timestamp")
    return datetime.fromtimestamp(ms/1000, UTC)


def _period_day(period):
    if not isinstance(period,str):
        raise ValueError("invalid observation period")
    if re.fullmatch(r"\d{4}-\d{2}",period):
        return date.fromisoformat(period+"-01")
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}",period):
        return date.fromisoformat(period)
    raise ValueError("invalid observation period")


def _num(x):
    if isinstance(x,bool):
        raise ValueError("invalid number")
    try:
        value=Decimal(str(x))
    except Exception as exc:
        raise ValueError("invalid number") from exc
    if not value.is_finite() or abs(value)>Decimal("1e24"):
        raise ValueError("invalid number")
    return value


def _pct(a,b):
    a,b=_num(a),_num(b)
    if a<=0:
        raise ValueError("positive baseline required")
    return str(((b/a-1)*100).quantize(Decimal("0.0001")))


def _treasury_values(row):
    ten,two=row["ten_year_pct"],row["two_year_pct"]
    return {"ten_year_pct":ten,"two_year_pct":two,"spread_bps":str((_num(ten)-_num(two))*100)}


def treasury_comparison(receipt, previous):
    """Compare the two latest complete observations in one verified capture."""
    base={"version":"treasury-2s10s-change-v1","evidence_id":receipt["evidence_id"]}
    if previous is None:
        return {**base,"state":"INSUFFICIENT_HISTORY"}
    period=receipt["observation_period"]
    old=previous["period"]
    if (not re.fullmatch(r"\d{4}-\d{2}-\d{2}",old) or old[:4]!=period[:4]
            or _period_day(old)>=_period_day(period)):
        raise ValueError("invalid Treasury comparison periods")
    baseline={"period":old,**_treasury_values(previous)}
    current={"period":period,**receipt["values"]}
    change=_num(current["spread_bps"])-_num(baseline["spread_bps"])
    return {**base,"state":"COMPARED","previous":baseline,"current":current,
            "spread_change_bps":str(change),
            "direction":"INCREASED" if change>0 else "DECREASED" if change<0 else "UNCHANGED"}


def _cpi_year_before(period):
    return f"{int(period[:4])-1:04d}-{period[5:]}"


def _cpi_comparison_periods(period):
    previous=(_period_day(period)-timedelta(days=1)).strftime("%Y-%m")
    return previous,_cpi_year_before(previous)


def cpi_yoy_comparison(receipt, previous):
    """Compare annual rates for consecutive calendar months in one unadjusted CPI-U capture."""
    period=receipt["observation_period"]
    month,year_before=_cpi_comparison_periods(period)
    base={"version":"bls-cpi-u-yoy-change-v1","evidence_id":receipt["evidence_id"],
          "historical_vintage_verified":False}
    if previous is None:
        return {**base,"state":"INSUFFICIENT_HISTORY","required_periods":[month,year_before]}
    if previous["period"]!=month or previous["prior_period"]!=year_before:
        raise ValueError("nonconsecutive CPI comparison")
    index,prior_index=previous["index"],previous["prior_index"]
    if any(not isinstance(value,str) or not 1<=_num(value)<=10000 for value in (index,prior_index)):
        raise ValueError("invalid CPI comparison input")
    baseline={"period":month,"prior_period":year_before,"index":index,"prior_index":prior_index,
              "yoy_pct":_pct(prior_index,index)}
    current={"period":period,"prior_period":_cpi_year_before(period),**receipt["values"]}
    change=_num(current["yoy_pct"])-_num(baseline["yoy_pct"])
    return {**base,"state":"COMPARED","previous":baseline,"current":current,"change_pp":str(change),
            "direction":"INCREASED" if change>0 else "DECREASED" if change<0 else "UNCHANGED"}


def project_multi_metric_sec_context(captures, *, cik, revenue_tag):
    """Offline research only: trusted per-concept (raw bytes, received ms) captures.

    The earliest receipt sets the common filing-availability proxy cutoff;
    the bundle itself is available no earlier than its latest receipt.
    """
    from .sec_multi_metric import analyze_aligned_annual_facts, metric_tags
    if not isinstance(captures,dict):
        raise ValueError("invalid SEC captures")
    tags=metric_tags(revenue_tag,captures)
    stamps=[]
    for tag in tags:
        sec.concept_url(cik,tag)
        entry=captures[tag]
        if not isinstance(entry,tuple) or len(entry)!=2:
            raise ValueError("invalid SEC capture entry")
        raw,stamp=entry
        _timestamp(stamp)
        if not isinstance(raw,bytes) or not raw or len(raw)>sec.MAX_SOURCE_BYTES:
            raise ValueError("invalid SEC capture body")
        stamps.append(stamp)
    cutoff,available=min(stamps),max(stamps)
    if available-cutoff>300000:
        raise ValueError("SEC captures outside common five-minute window")
    facts,receipts={},{}
    for tag in tags:
        raw,stamp=captures[tag]
        document=json.loads(raw)
        if not isinstance(document,dict):
            raise ValueError("invalid SEC snapshot")
        selected=sec._annual_facts(document,cik,tag,cutoff)
        if not selected or max(selected)-1 not in selected:
            raise ValueError("missing comparable annual periods")
        latest=max(selected)
        facts[tag]=(selected[latest-1],selected[latest])
        receipts[tag]={"source_url":sec.concept_url(cik,tag),"raw_sha256":digest(raw),
                       "captured_ms":stamp,"inputs":list(facts[tag])}
    metrics=analyze_aligned_annual_facts(facts,revenue_tag,cutoff)
    payload={"version":"sec-multi-metric-annual-v1","source":"sec_edgar",
             "cik":cik,"common_filing_cutoff_ms":cutoff,"available_at_ms":available,
             "receipts":receipts,"values":metrics,"historical_vintage_verified":False,
             "rights_status":"UNREVIEWED","admission":"NOT_ADMITTED",
             "grants_execution_authority":False}
    return {**payload,"evidence_id":digest(canonical(payload))}


def project_signed_sec_context(raw, captured_ms, *, cik, tag):
    """Separate research contract; not admitted into the legacy growth renderer.

    Caller supplies an operator-controlled raw capture. No network or user
    supplied financial estimates, no authority from this projection alone.
    """
    from .sec_signed_change import signed_annual_change, SIGNED_CONCEPTS
    _timestamp(captured_ms)
    url=sec.concept_url(cik,tag)
    if tag not in SIGNED_CONCEPTS or not isinstance(raw,bytes) or not raw or len(raw)>sec.MAX_SOURCE_BYTES:
        raise ValueError("unsupported signed SEC context")
    document=json.loads(raw)
    if not isinstance(document,dict):
        raise ValueError("invalid SEC snapshot")
    selected=sec._annual_facts(document,cik,tag,captured_ms)
    if not selected or max(selected)-1 not in selected:
        raise ValueError("missing comparable annual periods")
    latest=max(selected)
    prior,current=selected[latest-1],selected[latest]
    metrics=signed_annual_change(tag,prior,current)
    payload={"version":"sec-signed-annual-change-v1","source":"sec_edgar",
             "source_url":url,"cik":cik,"captured_ms":captured_ms,
             "available_at_ms":captured_ms,"raw_sha256":digest(raw),
             "inputs":[prior,current],"values":metrics,
             "historical_vintage_verified":False,"rights_status":"UNREVIEWED",
             "admission":"NOT_ADMITTED","causal_attribution":False,
             "grants_execution_authority":False}
    return {**payload,"evidence_id":digest(canonical(payload))}


def project(source, raw, captured_ms, *, year=None, cik=None, tag=None):
    """Reuse official source parsers, not benchmark tasks or sealed gold."""
    return _project(source,raw,captured_ms,year=year,cik=cik,tag=tag)[0]


def _project(source, raw, captured_ms, *, year=None, cik=None, tag=None):
    today=_timestamp(captured_ms).date()
    comparison_previous=None
    if source not in METRICS or not isinstance(raw,bytes) or not raw:
        raise ValueError("invalid source snapshot")
    if len(raw) > (sec.MAX_SOURCE_BYTES if source=="sec_edgar" else macro.MAX_BYTES):
        raise ValueError("source snapshot too large")
    if source=="bls_cpi":
        rows=macro._observations_bls(raw)
        if not rows:
            raise ValueError("no CPI observations")
        latest=rows[-1]
        by_month={row["period"]:row for row in rows}
        prior=by_month.get(_cpi_year_before(latest["period"]))
        if prior is None:
            raise ValueError("latest CPI missing comparable year")
        values={"index":latest["value"],"prior_index":prior["value"],
                "yoy_pct":_pct(prior["value"],latest["value"])}
        inputs=[prior,latest]
        url=macro.source_url(source)
        prev_month,prev_baseline=_cpi_comparison_periods(latest["period"])
        if prev_month in by_month and prev_baseline in by_month:
            comparison_previous={"period":prev_month,"prior_period":prev_baseline,
                                 "index":by_month[prev_month]["value"],"prior_index":by_month[prev_baseline]["value"]}
    elif source=="ecb_fx":
        rows=macro._observations_ecb(raw,"USD")
        if len(rows)<2:
            raise ValueError("insufficient ECB observations")
        prior,latest=rows[-2:]
        values={"usd_per_eur":latest["value"],"change_pct":_pct(prior["value"],latest["value"])}
        inputs=[prior,latest]
        url=macro.source_url(source,currency="USD")
    elif source=="treasury_yields":
        if year is None:
            raise ValueError("explicit Treasury year required")
        rows=macro._observations_treasury(raw)
        if not rows:
            raise ValueError("no Treasury observations")
        latest=rows[-1]
        if any(int(r["period"][:4])!=year for r in rows):
            raise ValueError("Treasury year mismatch")
        values=_treasury_values(latest)
        comparison_previous=rows[-2] if len(rows)>1 else None
        inputs=[latest]
        url=macro.source_url(source,year=year)
    else:
        url=sec.concept_url(cik,tag)
        document=json.loads(raw)
        selected=sec._annual_facts(document,cik,tag,captured_ms)
        if not selected:
            raise ValueError("no eligible SEC annual filing")
        latest_year=max(selected)
        if latest_year-1 not in selected:
            raise ValueError("latest SEC fiscal year missing comparable year")
        prior,latest=selected[latest_year-1],selected[latest_year]
        if not comparable_annual_periods(prior,latest) or latest["val"]<0:
            raise ValueError("noncomparable SEC annual periods")
        values={"cik":cik,"concept":tag,"current_usd":str(latest["val"]),
                "prior_usd":str(prior["val"]),"annual_change_pct":_pct(prior["val"],latest["val"])}
        inputs=[prior,latest]
        # No untrusted filing narratives enter the AI context.
        latest={**latest,"period":latest["end"]}
    period=latest["period"]
    if _period_day(period)>today:
        raise ValueError("future official observation")
    for row in inputs:
        day=_period_day(row.get("period",row.get("end")))
        if day>today:
            raise ValueError("future source input")
        if source=="sec_edgar" and _period_day(row["filed"])>today:
            raise ValueError("future filing")
    payload={"source":source,"source_url":url,"metric":METRICS[source],
             "observation_period":period,"captured_ms":captured_ms,"available_at_ms":captured_ms,
             "quality":"VALIDATED_SOURCE_SCHEMA","historical_vintage_verified":False,
             "calculation_reference":VERSION,"raw_sha256":digest(raw),
             "inputs":inputs,"values":values}
    return {**payload,"evidence_id":digest(canonical(payload))},comparison_previous


def capture(objects, *, include_sec=False, cik=None, tag=None):
    """One request per source, no retries, independent failures, no benchmark export."""
    if os.getenv("VETO_GLOBAL_CONTEXT_SOURCE_APPROVED")!="true":
        raise ValueError("official source approval required")
    if include_sec and os.getenv("VETO_SEC_SOURCE_APPROVED")!="true":
        raise ValueError("SEC source approval required")
    if include_sec:
        sec.concept_url(cik,tag)
    facts, failures={},{}
    from time import time
    for source in (*SOURCES, *(("sec_edgar",) if include_sec else ())):
        try:
            year=datetime.now(UTC).year
            if source=="sec_edgar":
                raw,stamp=sec.fetch_concept(cik,tag,os.getenv("VETO_SEC_USER_AGENT",""))
            else:
                raw,stamp=macro.fetch_official(source,year=year)
            receipt=project(source,raw,stamp,year=year,cik=cik,tag=tag)
            if objects.put(raw)!=receipt["raw_sha256"]:
                raise ValueError("raw snapshot storage mismatch")
            facts[source]=receipt
        except Exception as exc:
            failures[source]=type(exc).__name__
            log.warning("global_context_source_failed source=%s error_type=%s",source,type(exc).__name__)
    if not facts:
        raise RuntimeError("no verified official data")
    snapshot={"version":VERSION,"created_ms":int(time()*1000),
              "facts":facts,"failures":failures,"sec_requested":include_sec}
    data=canonical(snapshot)
    artifact=objects.put(data)
    if artifact!=digest(data):
        raise ValueError("context snapshot storage mismatch")
    return {"artifact_id":artifact,"sources":list(facts),"failed_sources":list(failures)}


def validate_receipt(source, receipt):
    if (receipt["source"] != source or receipt["metric"] != METRICS[source]
            or receipt["quality"] != "VALIDATED_SOURCE_SCHEMA"
            or receipt["historical_vintage_verified"] is not False
            or receipt["calculation_reference"] != VERSION
            or receipt["available_at_ms"] != receipt["captured_ms"]
            or receipt["evidence_id"] != digest(canonical({k:v for k,v in receipt.items() if k!="evidence_id"}))):
        raise ValueError("invalid official evidence receipt")
    _timestamp(receipt["captured_ms"])


def receipt_freshness(source, receipt, *, created_ms, original_cutoff_ms, as_of_ms):
    """Use the same two-clock policy at archive and response boundaries."""
    today = _timestamp(as_of_ms).date()
    original_day = _timestamp(original_cutoff_ms).date()
    _timestamp(created_ms)
    if not created_ms <= original_cutoff_ms <= as_of_ms:
        raise ValueError("invalid snapshot chronology")
    captured = receipt["captured_ms"]
    _timestamp(captured)
    period_day = _period_day(receipt["observation_period"])
    age = as_of_ms - captured
    period_age = (today - period_day).days
    if captured > created_ms or (original_day - period_day).days < 0:
        return age, period_age, "NOT_AVAILABLE_AT_CUTOFF"
    if age > MAX_AGE[source][0] * DAY or period_age > MAX_AGE[source][1]:
        return age, period_age, "STALE"
    return age, period_age, None


def join(objects, artifact_id, *, as_of_ms, original_cutoff_ms=None, include_sec=True,
         sources=None, compare_treasury=False, compare_cpi=False):
    """Verify each eligible source once, at both cutoffs when supplied."""
    _timestamp(as_of_ms)
    original=as_of_ms if original_cutoff_ms is None else original_cutoff_ms
    _timestamp(original)
    if original>as_of_ms:
        raise ValueError("original cutoff after current cutoff")
    if not isinstance(artifact_id,str) or not re.fullmatch(r"[a-f0-9]{64}",artifact_id):
        raise ValueError("invalid context artifact identity")
    raw=objects.get(artifact_id,max_bytes=128*1024)
    if digest(raw)!=artifact_id or len(raw)>128*1024:
        raise ValueError("invalid context artifact")
    snap=json.loads(raw)
    _timestamp(snap["created_ms"])
    if snap["version"]!=VERSION or snap["created_ms"]>original:
        raise ValueError("context snapshot not yet available")
    facts=snap["facts"]
    if not isinstance(facts,dict) or not set(facts)<=set(METRICS):
        raise ValueError("unexpected context facts")
    if sources is not None and (not isinstance(sources,tuple) or not sources or not set(sources)<=set(METRICS)):
        raise ValueError("invalid requested macro sources")
    accepted,missing={},{}
    derived={}
    for source in (*SOURCES, *(("sec_edgar",) if include_sec and snap.get("sec_requested") else ())):
        if sources is not None and source not in sources:
            continue
        r=facts.get(source)
        if r is None:
            missing[source]="UNAVAILABLE"
            continue
        try:
            validate_receipt(source,r)
            age,period_age,reason=receipt_freshness(
                source,r,created_ms=snap["created_ms"],original_cutoff_ms=original,as_of_ms=as_of_ms)
            if reason:
                missing[source]=reason
                continue

            limit=sec.MAX_SOURCE_BYTES if source=="sec_edgar" else macro.MAX_BYTES
            if not isinstance(r["raw_sha256"],str) or not re.fullmatch(r"[a-f0-9]{64}",r["raw_sha256"]):
                raise ValueError("invalid official raw digest")
        except (ValueError,TypeError,KeyError,AttributeError,ArithmeticError):
            missing[source]="EVIDENCE_REJECTED"
            continue
        try:
            source_bytes=objects.get(r["raw_sha256"],max_bytes=limit)
        except ValueError:
            missing[source]="EVIDENCE_REJECTED"
            continue
        except Exception:
            missing[source]="SOURCE_READ_UNAVAILABLE"
            continue
        try:
            if digest(source_bytes)!=r["raw_sha256"]:
                raise ValueError("official raw checksum mismatch")
            kwargs={}
            if source=="treasury_yields":
                kwargs["year"]=int(r["observation_period"][:4])
            elif source=="sec_edgar":
                kwargs={"cik":r["values"]["cik"],"tag":r["values"]["concept"]}
            replayed,previous=_project(source,source_bytes,r["captured_ms"],**kwargs)
            if replayed!=r:
                raise ValueError("official metric recomputation mismatch")
            if source=="treasury_yields" and compare_treasury:
                derived["treasury_comparison"]=treasury_comparison(r,previous)
            if source=="bls_cpi" and compare_cpi:
                derived["cpi_comparison"]=cpi_yoy_comparison(r,previous)
        except Exception:
            missing[source]="EVIDENCE_REJECTED"
            continue
        accepted[source]={**r,"capture_age_ms":age,"observation_age_days":period_age}
    status="READY" if not missing and accepted else "PARTIAL" if accepted else "UNAVAILABLE"
    return {"version":VERSION,"status":status,"as_of_ms":as_of_ms,"artifact_id":artifact_id,
            "snapshot_created_ms":snap["created_ms"],"original_cutoff_ms":original,
            "facts":accepted,"missing":missing,"causal_attribution":False,**derived,
            "limitations":["context only; no causal attribution to crypto moves",
                           "official snapshot vintages are not verified historical releases",
                           "ECB reference rate is not DXY or executable FX",
                           "annual SEC figures are not real-time equity prices",
                           "no S&P 500, Nasdaq, VIX, gold, oil, news or economic calendar"]}


def configured_context(as_of_ms, objects=None, *, sources=None, compare_treasury=False, compare_cpi=False):
    """Missing optional data never suppresses verified crypto observations."""
    if os.getenv("VETO_GLOBAL_CONTEXT_SOURCE_APPROVED")!="true":
        return {"version":VERSION,"status":"NOT_CONFIGURED","facts":{}}
    artifact_id=os.getenv("VETO_GLOBAL_CONTEXT_ARTIFACT_ID","")
    if not artifact_id:
        return {"version":VERSION,"status":"NOT_CONFIGURED","facts":{}}
    try:
        return join(objects if objects is not None else configured_objects(),artifact_id,as_of_ms=as_of_ms,
                    include_sec=os.getenv("VETO_SEC_SOURCE_APPROVED")=="true",sources=sources,
                    compare_treasury=compare_treasury,compare_cpi=compare_cpi)
    except Exception as exc:
        log.warning("global_context_unavailable error_type=%s",type(exc).__name__)
        return {"version":VERSION,"status":"UNAVAILABLE","facts":{}}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--include-sec",action="store_true")
    parser.add_argument("--cik",type=int)
    parser.add_argument("--tag",choices=sorted(sec.ALLOWED_TAGS))
    args=parser.parse_args()
    if args.include_sec and (args.cik is None or args.tag is None):
        parser.error("SEC requires explicit CIK and concept")
    print(json.dumps(capture(configured_objects(),include_sec=args.include_sec,
                             cik=args.cik,tag=args.tag),sort_keys=True))


if __name__=="__main__":
    main()
