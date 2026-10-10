"""H022 external-data capture CLI — intentionally MANUAL, no background service.

Run in authorized environment with network AFTER holdout begins:
  python -m veto_intelligence.research_replication_022_cli --out /tmp/h022-external
Check fixed design without network:
  python -m veto_intelligence.research_replication_022_cli --check-only

Writes an auditable external-provider manifest, local sanitized raw responses,
the normalized strictly UTC hourly source grid, and deterministic scores.
NEVER uploads unpublished study results or modifies trade/DB authority.
"""
from __future__ import annotations

import argparse
from dataclasses import asdict
from datetime import datetime,timezone
from hashlib import sha256
import json
from pathlib import Path
import time
from urllib.error import HTTPError,URLError
from urllib.parse import urlencode
from urllib.request import Request,urlopen

from .research_replication_022 import (
    START_EPOCH,END_EPOCH,SECONDS,PROTOCOL,EXPERIMENT,
    VENUES,Candle,check_candles,evaluate_h022,
)

def _utc(epoch:int)->str:
    return datetime.fromtimestamp(epoch,timezone.utc).isoformat().replace("+00:00","Z")


def _request(url:str)->tuple[dict,str]:
    if not(url.startswith("https://www.okx.com/api/v5/market/history-candles?") or
           url.startswith("https://api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/candles?")):
        raise ValueError("H022_URL_OUTSIDE_FROZEN_ALLOWLIST")
    q=Request(url,headers={
      "Accept":"application/json","User-Agent":"VETO-Frontier-H022-Research/1.0"
    },method="GET")
    try:
        with urlopen(q,timeout=18) as response:
            body=response.read(2_000_001)
            if len(body)>2_000_000:
                raise RuntimeError("H022_PROVIDER_RESPONSE_TOO_LARGE")
            payload=json.loads(body)
            if not isinstance(payload,dict):
                raise RuntimeError("H022_PROVIDER_UNEXPECTED_RESPONSE")
            return payload,sha256(body).hexdigest()
    except (URLError,HTTPError,TimeoutError) as exc:
        raise RuntimeError("H022_PROVIDER_UNAVAILABLE: "+type(exc).__name__) from exc


def fetch_okx(up_to:int)->tuple[list[Candle],list[dict]]:
    cursor=up_to*1000
    seen=set()
    candles=[]
    pages=[]
    # OKX "after" requests rows OLDER than cursor. First request begins
    # strictly before the last eligible complete UTC-hour timestamp + 1h.
    for page in range(24):
        url="https://www.okx.com/api/v5/market/history-candles?"+urlencode({
            "instId":"BTC-USDT","bar":"1H","limit":"100","after":str(cursor),
        })
        payload,digest=_request(url)
        if payload.get("code")!="0" or not isinstance(payload.get("data"),list):
            raise RuntimeError("H022_OKX_RESPONSE_NOT_SUCCESS")
        rows=payload["data"]
        pages.append({"query":url,"page":page,"httpBodySha256":digest,
                      "response":payload})
        if not rows:
            break
        oldest=cursor
        for row in rows:
            if not isinstance(row,list) or len(row)<9:
                raise RuntimeError("H022_OKX_MALFORMED_BAR")
            ts=int(row[0]);oldest=min(oldest,ts)
            if ts%1000 or ts//1000%SECONDS:
                raise RuntimeError("H022_OKX_UNALIGNED_TIME")
            if ts in seen:
                raise RuntimeError("H022_OKX_OVERLAPPING_PROVIDER_PAGES")
            seen.add(ts)
            if ts//1000<START_EPOCH or ts//1000>=up_to:
                continue
            if str(row[8])!="1":
                # No unclosed bar is admitted to an evidence dataset.
                continue
            candles.append(Candle(open_ts=ts//1000,
                close=float(row[4]),volume=float(row[7]),venue="OKX"))
        if oldest>=cursor:
            raise RuntimeError("H022_OKX_PAGINATION_DID_NOT_ADVANCE")
        cursor=oldest
        if cursor//1000<START_EPOCH or len(rows)<100:
            break
    else:
        raise RuntimeError("H022_OKX_PAGINATION_LIMIT_EXCEEDED")
    candles.sort(key=lambda c:c.open_ts)
    return check_candles(candles,"OKX"),pages


def fetch_coinbase(up_to:int)->tuple[list[Candle],list[dict]]:
    candles=[]
    pages=[]
    for start in range(START_EPOCH,up_to,250*SECONDS):
        end=min(up_to,start+250*SECONDS)
        url="https://api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/candles?"+urlencode({
            "start":str(start),"end":str(end),
            "granularity":"ONE_HOUR","limit":"300",
        })
        payload,digest=_request(url)
        if not isinstance(payload.get("candles"),list):
            raise RuntimeError("H022_COINBASE_RESPONSE_NOT_CANDLES")
        pages.append({"query":url,"httpBodySha256":digest,"response":payload})
        for bar in payload["candles"]:
            if not isinstance(bar,dict):
                raise RuntimeError("H022_COINBASE_MALFORMED_BAR")
            ts=int(bar["start"])
            if ts<start or ts>=end:continue
            candles.append(Candle(open_ts=ts,close=float(bar["close"]),
                volume=float(bar["volume"]),venue="COINBASE"))
    candles.sort(key=lambda c:c.open_ts)
    return check_candles(candles,"COINBASE"),pages


def _write_json(path:Path,object_data:object)->None:
    path.write_text(json.dumps(object_data,indent=2,ensure_ascii=False,
        sort_keys=True)+"\n",encoding="utf-8")


def capture(output:Path,*,now_epoch:int)->dict:
    if now_epoch<START_EPOCH+SECONDS:
        raise RuntimeError("H022_FUTURE_HOLDOUT_HAS_NO_ELIGIBLE_COMPLETED_CANDLE")
    if output.exists() and any(output.iterdir()):
        raise RuntimeError("H022_IMMUTABLE_SNAPSHOT_OUTPUT_DIRECTORY_NOT_EMPTY")
    # Floor to completed one-hour bars; source timestamps are hourly OPENS.
    up_to=min(END_EPOCH,(now_epoch//SECONDS)*SECONDS)
    if up_to<=START_EPOCH:
        raise RuntimeError("H022_NO_COMPLETE_HOURLY_SOURCE_YET")
    okx,okx_pages=fetch_okx(up_to)
    # Slightly spaced public requests; no new 24/7 poller, rate limit abuse.
    time.sleep(0.25)
    coinbase,cb_pages=fetch_coinbase(up_to)
    rows={"OKX":okx,"COINBASE":coinbase}
    # Final evaluation against real wall clock; H022 never accepts a manual
    # --asof switch to simulate completed periods.
    result=evaluate_h022(rows,now_epoch=now_epoch)
    output.mkdir(parents=True,exist_ok=True)
    responses={"captureAtUtc":_utc(now_epoch),
      "sources":{"OKX":okx_pages,"COINBASE":cb_pages}}
    normalized={"captureAtUtc":_utc(now_epoch),
      "protocol":PROTOCOL,"experimentId":EXPERIMENT,
      "sourceRows":{v:[asdict(c) for c in series] for v,series in rows.items()}}
    _write_json(output/"h022-provider-response-manifest.json",responses)
    _write_json(output/"h022-normalized-ohlcv.json",normalized)
    _write_json(output/"h022-descriptive-evaluation.json",asdict(result))
    return {"status":result.status,"captureAtUtc":_utc(now_epoch),
      "samples":{v:len(c) for v,c in rows.items()},
      "evaluation":str(output/"h022-descriptive-evaluation.json"),
      "researchAuthority":"NOT_VALIDATED"}


def main()->None:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out",type=Path)
    parser.add_argument("--check-only",action="store_true")
    args=parser.parse_args()
    if args.check_only:
        print(json.dumps({
          "experimentId":EXPERIMENT,"protocol":PROTOCOL,
          "startUtc":_utc(START_EPOCH),"endExclusiveUtc":_utc(END_EPOCH),
          "venues":VENUES,"status":"PRECOMMITTED_AWAITING_FUTURE_DATA",
          "externalResultsAvailable":False,"liveTradingEnabled":False,
        },indent=2));return
    if args.out is None:
        parser.error("--out is required for a provider capture")
    print(json.dumps(capture(args.out,now_epoch=int(time.time())),
                     indent=2,ensure_ascii=False))


if __name__=="__main__":
    main()
