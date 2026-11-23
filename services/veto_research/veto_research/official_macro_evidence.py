"""VETO AI P3: official BLS CPI, ECB FX and U.S. Treasury yield research.

This is an evidence benchmark, NOT a training job or a signal generator.
Crucial: historic observations from a present-day API response have UNKNOWN
historical publication/vintage status. Every fact in this module is available
to benchmark models no earlier than the independently stored snapshot's actual
capture time. Earlier as-of requests are rejected, not retroactively filled.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import os
import re
import time
import xml.etree.ElementTree as ET
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_EVEN
from pathlib import Path
from typing import Any

import httpx

from .finance_benchmark import canonical, digest, validate_case

VERSION = "veto-official-macro-fx-rates-pit-v1"
MAX_BYTES = 6 * 1024 * 1024
MAX_OBSERVATIONS = 12000
BLS_SERIES = "CUUR0000SA0"  # U.S. city average CPI-U all items, NSA
BLS_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/" + BLS_SERIES
ECB_CURRENCIES = frozenset({"USD", "GBP", "CHF", "JPY"})
ECB_BASE = "https://data-api.ecb.europa.eu/service/data/EXR/"
TREASURY_URL = ("https://home.treasury.gov/resource-center/data-chart-center/"
                "interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=")
HEX = re.compile(r"^[0-9a-f]{64}$")


def source_url(source: str, *, currency: str = "USD", year: int = 2026) -> str:
    if source == "bls_cpi":
        return BLS_URL
    if source == "ecb_fx":
        if currency not in ECB_CURRENCIES:
            raise ValueError("ECB currency not allowlisted")
        return ECB_BASE + f"D.{currency}.EUR.SP00.A?format=csvdata"
    if source == "treasury_yields":
        if not isinstance(year, int) or isinstance(year, bool) or not 1990 <= year <= 2100:
            raise ValueError("Treasury year outside verified archive range")
        return TREASURY_URL + str(year)
    raise ValueError("unknown official macro evidence source")


def _decimal(value: Any, name: str, *, low: Decimal, high: Decimal) -> Decimal:
    if isinstance(value, bool) or not isinstance(value, (str, int, float)):
        raise ValueError("invalid numeric " + name)
    if len(str(value)) > 48:
        raise ValueError("unbounded " + name)
    try:
        v = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValueError("malformed " + name) from exc
    if not v.is_finite() or not low <= v <= high:
        raise ValueError("out of range " + name)
    return v


def _missing(value: Any) -> bool:
    # Explicit official missing-data tokens. Never infer that a falsey
    # numerical rate or index is a missing observation.
    return value is None or (
        isinstance(value, str) and value.strip() in {"", "-", ".", ":"}
    )


def _day(s: Any) -> date:
    if not isinstance(s, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        raise ValueError("invalid observation date")
    return date.fromisoformat(s)


def _millis(value: Any, name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1_400_000_000_000:
        raise ValueError("invalid " + name)
    return value


def fetch_official(source: str, *, currency: str = "USD", year: int = 2026,
                   client: httpx.Client | None = None) -> tuple[bytes, int]:
    """Single allowlisted HTTPS read, bounded decompressed bytes; no redirects.

    Rate limiting for a multi-run scheduler is external. This CLI makes at
    most one request for each selected provider per invocation.
    """
    url = source_url(source, currency=currency, year=year)
    own = client is None
    if own:
        client = httpx.Client(timeout=httpx.Timeout(12), follow_redirects=False,
                              trust_env=False)
    try:
        with client.stream("GET", url, headers={
            "Accept": "application/json" if source == "bls_cpi" else
                      "application/vnd.sdmx.csv, text/csv" if source == "ecb_fx"
                      else "application/xml, text/xml",
            "User-Agent": "VETO-AI-Research/1.0 (official-data-read)"
        }) as response:
            if response.status_code != 200:
                raise ValueError("official source HTTP " + str(response.status_code))
            size = response.headers.get("content-length", "")
            if size.isdigit() and int(size) > MAX_BYTES:
                raise ValueError("official source payload too large")
            chunks, total = [], 0
            for chunk in response.iter_bytes():
                total += len(chunk)
                if total > MAX_BYTES:
                    raise ValueError("official source payload too large")
                chunks.append(chunk)
            raw = b"".join(chunks)
            if not raw:
                raise ValueError("empty official source response")
            content_type = response.headers.get("content-type", "").split(";")[0].lower()
            expected = {"bls_cpi": ("application/json",),
                        "ecb_fx": ("text/csv", "application/vnd.sdmx.csv",
                                   "application/vnd.sdmx.csv;version=1.0.0", "application/octet-stream"),
                        "treasury_yields": ("application/xml", "text/xml", "application/atom+xml")}
            # Some official datasets label their SDMX CSV as generic octet-stream;
            # all content is still parsed under strict allowlisted schemas.
            if content_type not in expected[source]:
                raise ValueError("unexpected official source content type")
            return raw, int(datetime.now(UTC).timestamp() * 1000)
    finally:
        if own:
            client.close()


def _observations_bls(raw: bytes) -> list[dict[str, Any]]:
    payload = json.loads(raw)
    if not isinstance(payload, dict) or payload.get("status") != "REQUEST_SUCCEEDED":
        raise ValueError("BLS API request not successful")
    results = payload.get("Results")
    if not isinstance(results, dict) or not isinstance(results.get("series"), list) or len(results["series"]) != 1:
        raise ValueError("unexpected BLS series response")
    series = results["series"][0]
    if not isinstance(series, dict) or series.get("seriesID") != BLS_SERIES:
        raise ValueError("BLS series identity mismatch")
    data = series.get("data")
    if not isinstance(data, list) or len(data) > MAX_OBSERVATIONS:
        raise ValueError("unbounded BLS data")
    observed = {}
    for row in data:
        if not isinstance(row, dict) or not isinstance(row.get("year"), str) or not re.fullmatch(r"20\d{2}|19\d{2}", row["year"]):
            raise ValueError("invalid BLS year")
        period = row.get("period")
        if not isinstance(period, str) or not re.fullmatch(r"M(0[1-9]|1[0-2])", period):
            continue  # annual M13 is NOT a monthly CPI observation
        date_key = f"{row['year']}-{period[1:]}"
        # Live official BLS responses can include a missing-value sentinel.
        # An absent observation is not a zero, a valid index, or an error
        # in already available historical observations.
        if _missing(row.get("value")):
            continue
        amount = _decimal(row.get("value"), "CPI index",
                          low=Decimal("1"), high=Decimal("10000"))
        if date_key in observed and observed[date_key] != amount:
            raise ValueError("contradictory BLS monthly CPI revision")
        observed[date_key] = amount
    return [{"period": d, "value": str(v)} for d,v in sorted(observed.items())]


def _observations_ecb(raw: bytes, currency: str) -> list[dict[str, Any]]:
    if currency not in ECB_CURRENCIES:
        raise ValueError("ECB currency not allowlisted")
    csv_text = raw.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(csv_text))
    required = {"FREQ", "CURRENCY", "CURRENCY_DENOM", "EXR_TYPE",
                "EXR_SUFFIX", "TIME_PERIOD", "OBS_VALUE"}
    if not reader.fieldnames or not required <= set(reader.fieldnames):
        raise ValueError("ECB CSV field contract mismatch")
    observed={}
    for i,row in enumerate(reader):
        if i >= MAX_OBSERVATIONS:
            raise ValueError("unbounded ECB rows")
        if (row.get("FREQ"),row.get("CURRENCY"),row.get("CURRENCY_DENOM"),
                row.get("EXR_TYPE"),row.get("EXR_SUFFIX")) != ("D",currency,"EUR","SP00","A"):
            raise ValueError("ECB series identity mismatch")
        stamp=_day(row.get("TIME_PERIOD")).isoformat()
        # SDMX CSV includes rows with a missing reference observation; these
        # must never be converted to 0 or used as real financial price points.
        if _missing(row.get("OBS_VALUE")):
            continue
        value=_decimal(row.get("OBS_VALUE"),"ECB FX reference",low=Decimal("0.000001"),
                       high=Decimal("1000000"))
        if stamp in observed and observed[stamp]!=value:
            raise ValueError("contradictory ECB reference rate")
        observed[stamp]=value
    return [{"period":k,"value":str(v)} for k,v in sorted(observed.items())]


def _observations_treasury(raw: bytes) -> list[dict[str, Any]]:
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("XML external declarations not accepted")
    root=ET.fromstring(raw)
    entries=[e for e in root.iter() if e.tag.endswith("}entry") or e.tag=="entry"]
    if len(entries)>MAX_OBSERVATIONS:
        raise ValueError("unbounded Treasury entries")
    observed={}
    for entry in entries:
        props=[n for n in entry.iter() if n.tag.endswith("}properties") or n.tag=="properties"]
        if len(props)!=1:
            raise ValueError("Treasury entry missing OData properties")
        values={el.tag.split("}")[-1]: (el.text or "").strip() for el in props[0]}
        day_text=values.get("NEW_DATE","")[:10]
        timestamp=_day(day_text).isoformat()
        if values.get("BC_10YEAR") in ("",None) or values.get("BC_2YEAR") in ("",None):
            continue
        ten=_decimal(values["BC_10YEAR"],"Treasury 10-year par yield",low=Decimal("-10"),high=Decimal("50"))
        two=_decimal(values["BC_2YEAR"],"Treasury 2-year par yield",low=Decimal("-10"),high=Decimal("50"))
        item=(ten,two)
        if timestamp in observed and observed[timestamp]!=item:
            raise ValueError("contradictory Treasury yield date")
        observed[timestamp]=item
    return [{"period":day,"ten_year_pct":str(vals[0]),"two_year_pct":str(vals[1])}
            for day,vals in sorted(observed.items())]


def _receipt(provider: str, url: str, raw_hash: str, observed: dict[str, Any],
             collected_at_ms: int) -> dict[str, Any]:
    value=dict(observed)
    provenance={"provider":provider,"source_url":url,"source_snapshot_sha256":raw_hash,
                "observation":value,"collected_at_ms":collected_at_ms}
    return {"source_hash":digest(provenance),"available_at_ms":collected_at_ms,
            "receipt":provenance}


def build_pack(source: str, raw: bytes, *, collected_at_ms: int,
               as_of_ms: int, currency: str = "USD", year: int = 2026) -> dict[str, Any]:
    """Create one held-out arithmetic task using an immutable latest snapshot.

    The as-of must be >= observed capture time; cannot claim access to older
    revisions by backdating an API query. This deliberately avoids optimistic
    historical replay based on today's revised aggregate.
    """
    collected_at_ms=_millis(collected_at_ms,"collection timestamp")
    as_of_ms=_millis(as_of_ms,"as-of timestamp")
    if as_of_ms < collected_at_ms:
        raise ValueError("historical as-of predates actual official snapshot capture")
    url=source_url(source,currency=currency,year=year)
    if not isinstance(raw,bytes) or not 0<len(raw)<=MAX_BYTES:
        raise ValueError("bounded official source bytes required")
    snapshot_hash=hashlib.sha256(raw).hexdigest()
    if source=="bls_cpi":
        observations=_observations_bls(raw)
    elif source=="ecb_fx":
        observations=_observations_ecb(raw,currency)
    else:
        observations=_observations_treasury(raw)
    if source=="bls_cpi":
        by_period={r["period"]:r for r in observations}
        for latest in reversed(observations):
            cur=latest["period"]
            old=f"{int(cur[:4])-1}-{cur[5:]}"
            if old in by_period:
                prior=by_period[old]
                receipts=[_receipt(source,url,snapshot_hash,x,collected_at_ms)
                          for x in (prior,latest)]
                first=Decimal(prior["value"])
                second=Decimal(latest["value"])
                result=((second/first)-1)*100
                question=(f"For the as-observed BLS CPI-U unadjusted index in {cur}, "
                          f"what is its 12-month percentage change from {old}? "
                          f"Give a two-decimal percentage answer and cite both index observations.")
                metric="CPI_UNADJUSTED_YOY_PERCENT"
                break
        else:
            raise ValueError("BLS snapshot contains no matched same-month year pair")
    elif source=="ecb_fx":
        if len(observations)<2:
            raise ValueError("insufficient ECB FX observations")
        prior,latest=observations[-2:]
        receipts=[_receipt(source,url,snapshot_hash,x,collected_at_ms)
                  for x in (prior,latest)]
        first=Decimal(prior["value"])
        second=Decimal(latest["value"])
        result=((second/first)-1)*100
        question=(f"What was the percentage change in the ECB daily "
                  f"EUR/{currency} reference rate on {latest['period']} versus "
                  f"{prior['period']}? A reference rate quotes {currency} per EUR. "
                  f"Cite both dates; do not interpret as a tradable fill.")
        metric="EUR_REFERENCE_FX_CHANGE_PERCENT"
    else:
        if not observations:
            raise ValueError("Treasury snapshot has no 2Y/10Y matched yields")
        latest=observations[-1]
        receipts=[_receipt(source,url,snapshot_hash,
                  {"period":latest["period"],"ten_year_pct":latest["ten_year_pct"]},
                  collected_at_ms),
                  _receipt(source,url,snapshot_hash,
                  {"period":latest["period"],"two_year_pct":latest["two_year_pct"]},
                  collected_at_ms)]
        result=(Decimal(latest["ten_year_pct"])-Decimal(latest["two_year_pct"]))*100
        question=(f"What is the U.S. Treasury nominal par yield curve "
                  f"10Y minus 2Y spread, in basis points, on {latest['period']}? "
                  f"Cite both official yields; do not treat them as coupon rates.")
        metric="TREASURY_10Y_MINUS_2Y_BPS"
    gold=str(result.quantize(Decimal("0.01"),rounding=ROUND_HALF_EVEN))
    case_id=("P3_"+source.upper()+"_"+(currency if source=="ecb_fx" else
             ("US" if source=="bls_cpi" else str(year)))+"_"+latest["period"].replace("-",""))
    task={
        "case_id":case_id, "domain":{"bls_cpi":"MACRO","ecb_fx":"FX",
                                    "treasury_yields":"RATES"}[source],
        "as_of_ms":as_of_ms, "question":question,
        "sources":receipts,
        "gold_facts":[{"fact_id":metric+"_PRIOR_OR_10Y","source_hash":receipts[0]["source_hash"]},
                      {"fact_id":metric+"_CURRENT_OR_2Y","source_hash":receipts[1]["source_hash"]}],
        "gold_numeric":{"value":gold,"unit":"bps" if source=="treasury_yields" else "percent",
                        "absolute_tolerance":"0.01"},
        "metric":metric,
        "observation_time":latest["period"],
        "historical_vintage_verified":False,
        "availability_basis":"ACTUAL_API_SNAPSHOT_COLLECTION_NOT_HISTORICAL_PUBLICATION",
    }
    validate_case(task)
    return {
        "version":VERSION, "provider":source,"official_url":url,
        "source_snapshot_sha256":snapshot_hash,"collected_at_ms":collected_at_ms,
        "as_of_ms":as_of_ms,"case_count":1,"cases":[task],
        "cases_sha256":digest([task]),"quality_claim":"NOT_ESTABLISHED",
        "historical_vintage_verified":False,"grants_execution_authority":False,
        "limitations":[
            "Current official API values may contain revisions after the original release.",
            "Publication-time history is unverified; fact availability is set to capture time only.",
            "One arithmetic task per snapshot is not an independent model performance benchmark.",
            "A model cannot change portfolio risk or submit orders using this pack.",
        ],
    }


def challenge(pack: dict[str, Any]) -> dict[str, Any]:
    """Do not send target values or gold answers to the model."""
    cases=_validate_pack(pack)
    return {"version":VERSION,"cases":[{k:v for k,v in c.items()
             if k not in ("gold_numeric","gold_facts")} for c in cases],
            "target_labels_disclosed":False,"quality_claim":"NOT_ESTABLISHED"}


def _validate_pack(pack: Any) -> list[dict[str,Any]]:
    if not isinstance(pack,dict) or pack.get("version")!=VERSION:
        raise ValueError("unrecognized P3 pack")
    cases=pack.get("cases")
    if (not isinstance(cases,list) or len(cases)!=1 or pack.get("case_count")!=len(cases) or
            pack.get("cases_sha256")!=digest(cases) or
            not isinstance(pack.get("source_snapshot_sha256"),str) or
            HEX.fullmatch(pack["source_snapshot_sha256"]) is None):
        raise ValueError("P3 pack checksum/size mismatch")
    for c in cases:
        validate_case(c)
        if any(s["receipt"].get("source_snapshot_sha256")!=pack["source_snapshot_sha256"]
               for s in c["sources"]):
            raise ValueError("P3 fact provenance does not match original snapshot")
        if any(s["available_at_ms"]!=pack.get("collected_at_ms") for s in c["sources"]):
            raise ValueError("P3 provenance changes fact availability")
    return cases


def score(pack: dict[str,Any], outputs: list[dict[str,Any]],
          *, pinned_gold_sha256: str, known_train_sources: list[str] | None = None) -> dict[str,Any]:
    cases=_validate_pack(pack)
    if not isinstance(pinned_gold_sha256,str) or not HEX.fullmatch(pinned_gold_sha256) or digest(pack)!=pinned_gold_sha256:
        raise ValueError("P3 gold checksum differs from independently pinned reference")
    train=known_train_sources if known_train_sources is not None else []
    if not isinstance(train,list) or any(not isinstance(x,str) or not HEX.fullmatch(x) for x in train):
        raise ValueError("invalid declared training source evidence")
    if set(train).intersection(s["source_hash"] for c in cases for s in c["sources"]):
        raise ValueError("P3 evaluation uses a known training source")
    if not isinstance(outputs,list) or len(outputs)>1000:
        raise ValueError("invalid or unbounded P3 model responses")
    results={}
    for output in outputs:
        if not isinstance(output,dict) or not isinstance(output.get("model_id"),str) or not re.fullmatch(r"[A-Za-z0-9_:-]{1,80}",output["model_id"]):
            raise ValueError("invalid P3 model identity")
        if output["model_id"] in results or output.get("case_id")!=cases[0]["case_id"]:
            raise ValueError("duplicated or unknown P3 answer")
        if output.get("action") not in ("RESEARCH","WAIT","NEEDS_REVIEW"):
            raise ValueError("P3 model cannot submit orders")
        citations=output.get("citations")
        if not isinstance(citations,list) or len(citations)>8 or any(
                not isinstance(x,str) or not HEX.fullmatch(x) for x in citations):
            raise ValueError("invalid P3 answer citations")
        expected={x["source_hash"] for x in cases[0]["sources"]}
        grounded=len(citations)==len(expected) and set(citations)==expected
        abstention=output["action"]!="RESEARCH"
        number=output.get("answer")
        if abstention and number is not None or not abstention and number is None:
            raise ValueError("P3 abstention and answer contradict each other")
        numeric=None
        if number is not None:
            numeric=_decimal(number,"P3 model answer",low=Decimal("-100000"),
                             high=Decimal("100000"))
        gold=Decimal(cases[0]["gold_numeric"]["value"])
        matched=numeric is not None and abs(gold-numeric)<=Decimal("0.01")
        results[output["model_id"]]={
            "numeric_match":matched,"citation_complete":grounded,
            "abstained":abstention,"correct_with_evidence":bool(matched and grounded and not abstention)
        }
    return {"version":VERSION,"evaluated_case_count":1,"results":results,
            "gold_sha256":pinned_gold_sha256,
            "training_source_gate":"CHECKED" if known_train_sources is not None else "NOT_DECLARED",
            "historical_vintage_verified":False,"quality_claim":"NOT_ESTABLISHED",
            "grants_model_promotion_authority":False,"grants_execution_authority":False}


def _write_new(path:Path,payload:bytes,mode:int) -> None:
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,"O_NOFOLLOW",0),mode)
    with os.fdopen(fd,"wb") as handle:
        handle.write(payload)


def main() -> None:
    parser=argparse.ArgumentParser(description="VETO AI official macro / FX / rates evidence lab")
    cmds=parser.add_subparsers(dest="command",required=True)
    make=cmds.add_parser("create")
    make.add_argument("--source",required=True,choices=["bls_cpi","ecb_fx","treasury_yields"])
    make.add_argument("--currency",choices=sorted(ECB_CURRENCIES),default="USD")
    make.add_argument("--year",type=int,default=2026)
    make.add_argument("--raw",type=Path,required=True)
    make.add_argument("--gold",type=Path,required=True)
    make.add_argument("--challenge",type=Path,required=True)
    grade=cmds.add_parser("score")
    grade.add_argument("--gold",type=Path,required=True)
    grade.add_argument("--outputs",type=Path,required=True)
    grade.add_argument("--pinned-gold-sha256",required=True)
    grade.add_argument("--train-source-hashes",type=Path)
    args=parser.parse_args()
    if args.command=="create":
        files=[args.raw.resolve(),args.gold.resolve(),args.challenge.resolve()]
        if len(set(files))!=3 or any(path.exists() for path in files):
            raise ValueError("P3 output paths must be distinct and new")
        raw,collected=fetch_official(args.source,currency=args.currency,year=args.year)
        pack=build_pack(args.source,raw,collected_at_ms=collected,as_of_ms=collected,
                        currency=args.currency,year=args.year)
        _write_new(args.raw,raw,0o600)
        _write_new(args.gold,canonical(pack),0o600)
        _write_new(args.challenge,canonical(challenge(pack)),0o600)
        print(json.dumps({"gold_sha256":digest(pack),"snapshot_sha256":pack["source_snapshot_sha256"],
                          "case_id":pack["cases"][0]["case_id"],"source":args.source,
                          "quality_claim":"NOT_ESTABLISHED"}))
    else:
        pack=json.loads(args.gold.read_text(encoding="utf-8"))
        outputs=json.loads(args.outputs.read_text(encoding="utf-8"))
        sources=(json.loads(args.train_source_hashes.read_text(encoding="utf-8"))
                 if args.train_source_hashes else None)
        print(canonical(score(pack,outputs,pinned_gold_sha256=args.pinned_gold_sha256,
                              known_train_sources=sources)).decode())


if __name__=="__main__":
    main()
