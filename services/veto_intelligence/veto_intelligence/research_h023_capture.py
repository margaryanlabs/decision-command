"""H023: OPTIONAL prospective one-hour external-venue source recorder.

The worker starts only with VETO_RESEARCH_H023_CAPTURE_ENABLED=1.
Existing VETO broker, autonomy, research-forward and H017 tasks are isolated
from network/source failures here. No keys, authenticated endpoints, order
functions, retrospective source recovery or new paid Railway service.

At xx:01 through xx:15 UTC, accept only the candle that CLOSED at xx:00,
recording a DB-clock timestamp after the REST request. Missing hours remain
missing forever. Future post-window observations cannot be inserted.
"""
from __future__ import annotations

import asyncio
from datetime import datetime,timezone
from decimal import Decimal,InvalidOperation
from hashlib import sha256
import json
import math
from typing import Any

from typing import TYPE_CHECKING
if TYPE_CHECKING:
    import asyncpg
from urllib.parse import urlencode
from urllib.request import Request,urlopen

from .research_replication_022 import START_EPOCH,END_EPOCH,SECONDS,EXPERIMENT

H023_PROTOCOL="veto-h023-external-capture-v1"
VENUE_NAMES={"OKX":"BTC-USDT","COINBASE":"BTC-USD"}
OKX_URL="https://www.okx.com/api/v5/market/history-candles"
COINBASE_URL="https://api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/candles"
HTTP_TIMEOUT_SECONDS=12
MIN_RECEIPT_LAG_SECONDS=60
MAX_RECEIPT_LAG_SECONDS=900


def eligible_hour(now_epoch:int)->int|None:
    if not isinstance(now_epoch,int) or isinstance(now_epoch,bool):
        raise ValueError("H023_INVALID_CLOCK")
    current_open=(now_epoch//SECONDS)*SECONDS
    previous_open=current_open-SECONDS
    seconds_after_close=now_epoch-current_open
    if (previous_open<START_EPOCH or previous_open>=END_EPOCH or
        seconds_after_close<MIN_RECEIPT_LAG_SECONDS or
        seconds_after_close>MAX_RECEIPT_LAG_SECONDS):
        return None
    return previous_open


def _canonical_ts(epoch:int)->str:
    return datetime.fromtimestamp(epoch,timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _numeric(value:Any)->Decimal:
    if isinstance(value,bool):
        raise ValueError("H023_INVALID_NUMERIC_SOURCE_FIELD")
    try:
        n=Decimal(str(value))
    except (InvalidOperation,ValueError,TypeError) as err:
        raise ValueError("H023_INVALID_NUMERIC_SOURCE_FIELD") from err
    if not n.is_finite() or n<0:
        raise ValueError("H023_NONFINITE_OR_NEGATIVE_PROVIDER_NUMBER")
    return n


def parse_source_bar(venue:str,payload:dict[str,Any],target_ts:int)->tuple[Decimal,Decimal,dict[str,str]]:
    if venue not in VENUE_NAMES:
        raise ValueError("H023_UNREGISTERED_SOURCE_VENUE")
    if not isinstance(payload,dict):
        raise ValueError("H023_PROVIDER_NOT_JSON_OBJECT")
    found: list[tuple[Decimal,Decimal,dict[str,str]]]=[]
    if venue=="OKX":
        if payload.get("code")!="0" or not isinstance(payload.get("data"),list):
            raise ValueError("H023_OKX_PROVIDER_NOT_READY")
        for row in payload["data"]:
            if not isinstance(row,list) or len(row)<9:
                raise ValueError("H023_OKX_MALFORMED_CANDLE")
            ts=int(row[0])
            if ts!=target_ts*1000:
                continue
            if str(row[8])!="1":
                raise ValueError("H023_OKX_UNCLOSED_CANDLE")
            closing=_numeric(row[4]); volume=_numeric(row[5])
            found.append((closing,volume,{
                "venue":"OKX","instrument":"BTC-USDT",
                "barOpenTs":_canonical_ts(target_ts),
                "close":str(closing),"volume":str(volume),"confirm":"1",
            }))
    else:
        raw=payload.get("candles")
        if not isinstance(raw,list):
            raise ValueError("H023_COINBASE_PROVIDER_NOT_READY")
        for candle in raw:
            if not isinstance(candle,dict):
                raise ValueError("H023_COINBASE_MALFORMED_CANDLE")
            if int(candle["start"])!=target_ts:
                continue
            closing=_numeric(candle["close"]);volume=_numeric(candle["volume"])
            found.append((closing,volume,{
                "venue":"COINBASE","instrument":"BTC-USD",
                "barOpenTs":_canonical_ts(target_ts),
                "close":str(closing),"volume":str(volume),
            }))
    if len(found)!=1:
        raise ValueError("H023_SOURCE_CANDLE_MISSING_OR_DUPLICATED")
    if found[0][0]<=0:
        raise ValueError("H023_INVALID_CLOSING_PRICE")
    return found[0]


def _get_response(url:str,params:dict[str,str])->tuple[dict[str,Any],str,str]:
    """Bounded, public allowlisted HTTPS. Run ONLY under asyncio.to_thread."""
    if url not in (OKX_URL,COINBASE_URL):
        raise ValueError("H023_DISALLOWED_NETWORK_TARGET")
    target=url+"?"+urlencode(params)
    request=Request(target,headers={
      "Accept":"application/json",
      "User-Agent":"VETO-H023-Public-Research/1.0",
    },method="GET")
    with urlopen(request,timeout=HTTP_TIMEOUT_SECONDS) as response:
        body=response.read(350_001)
        if len(body)>350_000:
            raise RuntimeError("H023_PROVIDER_RESPONSE_TOO_LARGE")
        payload=json.loads(body)
    if not isinstance(payload,dict):
        raise ValueError("H023_PROVIDER_NON_OBJECT")
    return payload,sha256(body).hexdigest(),body.decode('utf-8')


async def fetch_closed_hour(
    venue:str,target_ts:int,
)->tuple[Decimal,Decimal,dict[str,str],str,str]:
    if venue=="OKX":
        request_url=OKX_URL
        params={
            "instId":"BTC-USDT","bar":"1H","limit":"5",
            # OKX after=timestamp returns candles strictly OLDER than
            # the supplied UTC hour OPEN, so target+1h is the upper bound.
            "after":str((target_ts+SECONDS)*1000),
        }
    elif venue=="COINBASE":
        request_url=COINBASE_URL
        params={
            "start":str(target_ts),"end":str(target_ts+SECONDS),
            "granularity":"ONE_HOUR","limit":"5",
        }
    else:
        raise ValueError("H023_SOURCE_VENUE_NOT_ALLOWED")
    payload,body_digest,raw_body=await asyncio.to_thread(_get_response,request_url,params)
    close,vol,evidence=parse_source_bar(venue,payload,target_ts)
    return close,vol,evidence,body_digest,raw_body


async def capture_tick(pool:asyncpg.Pool,*,now_epoch:int)->dict[str,Any]:
    target=eligible_hour(now_epoch)
    if target is None:
        return {"state":"OUTSIDE_ELIGIBLE_CLOSED_HOUR_WINDOW","new":0,"errors":0}
    ts=datetime.fromtimestamp(target,timezone.utc)
    async with pool.acquire() as conn:
        existing=await conn.fetch(
           """select venue,bar_open_ts from veto.research_h023_capture
                 where experiment_key=$1 and bar_open_ts=$2""",EXPERIMENT,ts)
    done={str(row["venue"]) for row in existing}
    collected=0;errors=0
    # Rate-limited: at most 2 public HTTPS GETs per eligible tick.
    # No asynchronous HTTP dependencies and no URL supplied by user/DB.
    for venue in ("OKX","COINBASE"):
        if venue in done:continue
        try:
            closing,vol,evidence,digest,raw_body=await fetch_closed_hour(venue,target)
            # Do not turn a late response into an earlier false timestamp.
            if eligible_hour(int(datetime.now(timezone.utc).timestamp()))!=target:
                raise RuntimeError("H023_PROVIDER_RETURNED_AFTER_CAPTURE_DEADLINE")
            async with pool.acquire() as conn:
                status=await conn.execute(
                  """insert into veto.research_h023_capture
                     (experiment_key,venue,instrument,bar_open_ts,
                      closing_price,volume_base,provider_body_sha256,
                      provider_row_json,provider_body_raw)
                     values($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
                     on conflict(experiment_key,venue,bar_open_ts)
                     do nothing""",
                  EXPERIMENT,venue,VENUE_NAMES[venue],ts,
                  closing,vol,digest,json.dumps(evidence),raw_body,
                )
                if status=="INSERT 0 1":
                    collected+=1
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            errors+=1
            print(json.dumps({"service":"research-h023-capture",
                "state":"PROVIDER_SOURCE_UNAVAILABLE",
                "venue":venue,"hour":_canonical_ts(target),
                "error":type(exc).__name__,
                "message":str(exc)[:140],
                "realTrading":False}))
    return {"state":"COMPLETED_SOURCE_WINDOW" if errors==0 else "DEGRADED",
            "target":_canonical_ts(target),"new":collected,"errors":errors}


async def capture_loop(pool:asyncpg.Pool,*,interval_seconds:int=60)->None:
    if not 30<=interval_seconds<=240:
        raise ValueError("H023_LOOP_INTERVAL_OUT_OF_RANGE")
    print(json.dumps({"service":"research-h023-capture","state":"OPT_IN_STARTED",
        "experiment":EXPERIMENT,"liveTrading":False,
        "sourceSigned":False,"noHistoricalBackfill":True}))
    while True:
        try:
            async with asyncio.timeout(27):
                state=await capture_tick(pool,now_epoch=int(datetime.now(timezone.utc).timestamp()))
            if state.get("new"):
                print(json.dumps({"service":"research-h023-capture",
                                  "realTrading":False,**state}))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({"service":"research-h023-capture","state":"ISOLATED_FAILED",
                              "error":type(exc).__name__,
                              "message":str(exc)[:170],"realTrading":False}))
        await asyncio.sleep(interval_seconds)
