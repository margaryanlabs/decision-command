"""Explicit public snapshot capture; no streaming, account or execution access."""
import argparse
import hashlib
import json
import os
import re
from decimal import Decimal, localcontext
from pathlib import Path
from time import time

VERSION = "microstructure-v1"
SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT")
LIMIT = 100
MAX_BYTES = 128 * 1024
SOURCES = {
    "depth": ("https://api.binance.us/api/v3/depth", "binance_us", "spot"),
    "open_interest": ("https://fapi.binance.com/fapi/v1/openInterest", "binance", "usdm_perpetual"),
    "funding": ("https://fapi.binance.com/fapi/v1/fundingRate", "binance", "usdm_perpetual"),
}


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def digest(value):
    return hashlib.sha256(value).hexdigest()


def number(value, signed=False):
    if not isinstance(value, str) or not re.fullmatch(r"-?[0-9]{1,24}(?:\.[0-9]{1,18})?", value):
        raise ValueError("invalid decimal")
    result = Decimal(value)
    if not signed and result < 0:
        raise ValueError("negative decimal")
    return result


def stamp(value):
    return type(value) is int and 10**12 <= value <= 4102444800000


def project(source, symbol, raw, requested, captured):
    if source not in SOURCES or symbol not in SYMBOLS or not isinstance(raw, bytes) or not 0 < len(raw) <= MAX_BYTES:
        raise ValueError("invalid source scope or size")
    if not stamp(requested) or not stamp(captured) or not 0 <= captured-requested <= 10000:
        raise ValueError("invalid capture window")
    data = json.loads(raw)
    url, venue, market = SOURCES[source]
    provider_ms = None
    with localcontext() as ctx:
        ctx.prec = 64
        if source == "depth":
            if not isinstance(data, dict) or type(data.get("lastUpdateId")) is not int or data["lastUpdateId"] <= 0:
                raise ValueError("invalid book identity")
            def levels(side):
                rows = data.get(side)
                if not isinstance(rows, list) or not 1 <= len(rows) <= LIMIT:
                    raise ValueError("empty or oversized book")
                parsed = []
                for row in rows:
                    if not isinstance(row, list) or len(row) != 2:
                        raise ValueError("invalid level")
                    p, q = map(number, row)
                    if p <= 0 or q <= 0 or (parsed and not (p < parsed[-1][0] if side == "bids" else p > parsed[-1][0])):
                        raise ValueError("invalid book ordering or quantity")
                    parsed.append((p, q))
                return parsed
            bids, asks = levels("bids"), levels("asks")
            bid, ask = bids[0][0], asks[0][0]
            if bid >= ask:
                raise ValueError("crossed or locked book")
            mid = (bid+ask)/2
            bands = []
            for bps in (10, 50, 100):
                lower, upper = mid*(1-Decimal(bps)/10000), mid*(1+Decimal(bps)/10000)
                b = sum((p*q for p,q in bids if p >= lower), Decimal(0))
                a = sum((p*q for p,q in asks if p <= upper), Decimal(0))
                covered = bids[-1][0] <= lower and asks[-1][0] >= upper
                bands.append({"bps":bps,"bid_usdt_observed":str(b),"ask_usdt_observed":str(a),
                              "boundary_reached_both_sides":covered,
                              "imbalance":str((b-a)/(b+a)) if covered and b+a else None})
            facts = {"update_id":data["lastUpdateId"],"best_bid":str(bid),"best_ask":str(ask),"mid":str(mid),
                     "spread_bps":str((ask-bid)/mid*10000),"bid_levels":len(bids),"ask_levels":len(asks),"bands":bands}
        elif source == "open_interest":
            if not isinstance(data, dict) or data.get("symbol") != symbol:
                raise ValueError("instrument mismatch")
            provider_ms = data.get("time")
            if not stamp(provider_ms) or not 0 <= captured-provider_ms <= 60000:
                raise ValueError("stale or future open interest")
            facts = {"reported_open_interest":str(number(data.get("openInterest"))),"unit":"PROVIDER_REPORTED_QUANTITY"}
        else:
            if not isinstance(data,list) or len(data)!=1 or not isinstance(data[0],dict) or data[0].get("symbol")!=symbol:
                raise ValueError("invalid funding settlement")
            row = data[0]
            provider_ms = row.get("fundingTime")
            if not stamp(provider_ms) or not 0 <= requested-provider_ms <= 86400000:
                raise ValueError("stale or future funding settlement")
            rate, mark = number(row.get("fundingRate"),signed=True), number(row.get("markPrice"))
            if mark<=0 or abs(rate)>1:
                raise ValueError("invalid funding values")
            facts = {"settled_funding_rate":str(rate),"settled_funding_pct":str(rate*100),"settlement_mark_price":str(mark)}
    receipt = {"version":VERSION,"source":source,"source_url":url,"scope":{"instrument":symbol,"venue":venue,"market":market,"quote":"USDT"},
               "requested_ms":requested,"captured_ms":captured,"provider_time_ms":provider_ms,"raw_sha256":digest(raw),"facts":facts,
               "decision":"WAIT","grants_execution_authority":False}
    return {**receipt,"evidence_id":digest(canonical(receipt))}


def capture(client, source, symbol, clock=lambda: int(time()*1000)):
    if source not in SOURCES or symbol not in SYMBOLS:
        raise ValueError("invalid capture scope")
    flag = "VETO_SPOT_DEPTH_SOURCE_APPROVED" if source=="depth" else "VETO_USDM_CONTEXT_SOURCE_APPROVED"
    if os.getenv(flag)!="true":
        raise ValueError("explicit source approval required")
    requested = clock()
    params = {"symbol":symbol}
    if source=="depth":
        params["limit"]=LIMIT
    elif source=="funding":
        params.update(limit=1,endTime=requested)
    raw=bytearray()
    with client.stream("GET",SOURCES[source][0],params=params) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            if len(raw)+len(chunk)>MAX_BYTES:
                raise ValueError("oversized response")
            raw.extend(chunk)
    data=bytes(raw)
    return project(source,symbol,data,requested,clock()),data


def main():
    import httpx
    from .objects import FilesystemObjects
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",choices=SOURCES,required=True)
    parser.add_argument("--symbol",choices=SYMBOLS,required=True)
    parser.add_argument("--directory",type=Path,required=True)
    args=parser.parse_args()
    args.directory.mkdir(mode=0o700,parents=True,exist_ok=True)
    if args.directory.is_symlink() or not args.directory.is_dir() or args.directory.stat().st_mode & 0o077 or args.directory.stat().st_uid!=os.getuid():
        parser.error("private owner-only directory required")
    with httpx.Client(timeout=8,follow_redirects=False,trust_env=False) as client:
        receipt,raw=capture(client,args.source,args.symbol)
    store=FilesystemObjects(args.directory/"objects")
    if store.put(raw)!=receipt["raw_sha256"]:
        raise ValueError("raw storage mismatch")
    encoded=canonical(receipt)
    artifact=store.put(encoded)
    if artifact!=digest(encoded):
        raise ValueError("receipt storage mismatch")
    print(json.dumps({"artifact_id":artifact,**receipt},sort_keys=True))


if __name__=="__main__":
    main()
