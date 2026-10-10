"""H024: optional prospective PUBLIC order-book witness for H021.

This is an external provider quote shortly AFTER a previously published
WAIT/VETO transition (5–180 seconds), never at decision-time and NEVER a fill.
First use is gated by an immutable DB-clock registration. Missing provider,
provider clock skew, booking failure or expired proof stays MISSING.
No authenticated endpoints, exchange keys, trading API, model promotion,
fees/funding assumptions, or retrospective repair.
"""
from __future__ import annotations

import asyncio
from datetime import datetime,timezone
from decimal import Decimal,InvalidOperation
from hashlib import sha256
import json
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request,urlopen

from typing import TYPE_CHECKING
if TYPE_CHECKING:
    import asyncpg

PROTOCOL="VETO-H024-POST-EVENT-PUBLIC-L2-V1"
VENUES=("BINANCE_USDM","HYPERLIQUID")
SYMBOLS=("BTC","ETH","SOL")
BINANCE="https://fapi.binance.com/fapi/v1/depth"
HYPERLIQUID="https://api.hyperliquid.xyz/info"
MAX_BODY_BYTES=40_000
MAX_PROVIDER_CLOCK_SKEW_MS=15_000
MAX_PROOF_AGE_SECONDS=180
START_AGE_SECONDS=5
# Selected at registration. This is *not* a signal-time executable spread.
SQL_FUTURE_EVENTS="""select e.proof_id,e.symbol,e.ledger_created_at
from public.veto_research_h021_events e
join public.veto_research_h024_protocol p
  on p.protocol_id='VETO-H024-POST-EVENT-PUBLIC-L2-V1'
where e.ledger_created_at>=p.first_eligible_created_at
  and e.ledger_created_at<=clock_timestamp()-interval '5 seconds'
  and e.ledger_created_at>clock_timestamp()-interval '155 seconds'
  and exists(
    select 1 from (values ('BINANCE_USDM'::text),('HYPERLIQUID'::text)) v(venue)
    where not exists(
      select 1 from public.veto_research_h024_quote q
      where q.proof_id=e.proof_id and q.venue=v.venue
    )
  )
order by e.ledger_created_at asc limit 6"""


def _num(raw:Any)->Decimal:
    if isinstance(raw,bool) or not isinstance(raw,(str,int,float,Decimal)):
        raise ValueError("H024_BAD_NUMERIC")
    try:
        n=Decimal(str(raw))
    except (InvalidOperation,ValueError,TypeError) as error:
        raise ValueError("H024_BAD_NUMERIC") from error
    if not n.is_finite() or n<=0:
        raise ValueError("H024_NON_POSITIVE_BOOK")
    return n


def parse_order_book(venue:str,symbol:str,payload:Any,*,now_ms:int)->dict[str,Any]:
    if venue not in VENUES or symbol not in SYMBOLS or not isinstance(payload,dict):
        raise ValueError("H024_INVALID_SOURCE")
    if venue=="BINANCE_USDM":
        bids=payload.get("bids");asks=payload.get("asks")
        if not isinstance(bids,list) or not isinstance(asks,list) or not bids or not asks:
            raise ValueError("H024_NO_BID_ASK")
        first_bid=bids[0];first_ask=asks[0]
        if not isinstance(first_bid,list) or not isinstance(first_ask,list) or len(first_bid)!=2 or len(first_ask)!=2:
            raise ValueError("H024_INVALID_LEVEL")
        bid,bid_sz=_num(first_bid[0]),_num(first_bid[1])
        ask,ask_sz=_num(first_ask[0]),_num(first_ask[1])
        provider_time=payload.get("T")
        provider_symbol=symbol+"USDT"
    else:
        if payload.get("coin")!=symbol or not isinstance(payload.get("levels"),list):
            raise ValueError("H024_INVALID_HYPERLIQUID_BOOK")
        sides=payload["levels"]
        if len(sides)!=2 or not all(isinstance(side,list) and side for side in sides):
            raise ValueError("H024_MISSING_HYPERLIQUID_SIDE")
        bidrow,askrow=sides[0][0],sides[1][0]
        if not isinstance(bidrow,dict) or not isinstance(askrow,dict):
            raise ValueError("H024_INVALID_HYPERLIQUID_LEVEL")
        bid,bid_sz=_num(bidrow.get("px")),_num(bidrow.get("sz"))
        ask,ask_sz=_num(askrow.get("px")),_num(askrow.get("sz"))
        provider_time=payload.get("time")
        provider_symbol=symbol
    if (not isinstance(provider_time,int) or isinstance(provider_time,bool) or
       provider_time<=0 or abs(now_ms-provider_time)>MAX_PROVIDER_CLOCK_SKEW_MS):
        raise ValueError("H024_PROVIDER_CLOCK_NOT_FRESH")
    if ask<bid:
        raise ValueError("H024_CROSSED_BOOK")
    spread=Decimal(10000)*(ask-bid)/((ask+bid)/2)
    if spread>Decimal(1000):
        raise ValueError("H024_EXTREME_SPREAD")
    return{"venue":venue,"symbol":symbol,"provider_symbol":provider_symbol,
        "provider_time":datetime.fromtimestamp(provider_time/1000,timezone.utc),
        "bid_price":bid,"ask_price":ask,"bid_quantity":bid_sz,"ask_quantity":ask_sz,
        "spread_bps":spread}


def _receive_public_response(venue:str,symbol:str)->tuple[dict[str,Any],str,str,int]:
    if venue=="BINANCE_USDM":
        url=BINANCE+"?"+urlencode({"symbol":symbol+"USDT","limit":"5"})
        req=Request(url,headers={"Accept":"application/json",
           "User-Agent":"VETO-H024-Public-L2/1.0"},method="GET")
    elif venue=="HYPERLIQUID":
        data=json.dumps({"type":"l2Book","coin":symbol},separators=(",",":")).encode()
        req=Request(HYPERLIQUID,data=data,headers={"Content-Type":"application/json",
          "Accept":"application/json","User-Agent":"VETO-H024-Public-L2/1.0"},method="POST")
    else:
        raise ValueError("H024_DISALLOWED_VENUE")
    with urlopen(req,timeout=6) as response:
        raw=response.read(MAX_BODY_BYTES+1)
        if len(raw)>MAX_BODY_BYTES:
            raise ValueError("H024_PROVIDER_BODY_TOO_LARGE")
    now_ms=int(datetime.now(timezone.utc).timestamp()*1000)
    body=raw.decode("utf-8")
    payload=json.loads(body)
    return payload,body,sha256(raw).hexdigest(),now_ms


async def capture_tick(pool:asyncpg.Pool)->dict[str,int]:
    counters={"eligible":0,"written":0,"unavailable":0,"expired":0}
    async with pool.acquire() as conn:
        events=await conn.fetch(SQL_FUTURE_EVENTS)
    counters["eligible"]=len(events)
    # A failure in one external provider cannot be exchanged for fake prices
    # from another one. Each missing (proof,venue) remains missing permanently.
    for row in events:
        symbol=str(row["symbol"])
        if symbol not in SYMBOLS:
            continue
        for venue in VENUES:
            try:
                async with pool.acquire() as conn:
                    exists=await conn.fetchval(
                        "select exists(select 1 from public.veto_research_h024_quote where proof_id=$1 and venue=$2)",
                        row["proof_id"],venue,
                    )
                if exists:
                    continue
                payload,body,digest,received_ms=await asyncio.to_thread(_receive_public_response,venue,symbol)
                now_ms=int(datetime.now(timezone.utc).timestamp()*1000)
                quoted=parse_order_book(venue,symbol,payload,now_ms=now_ms)
                # Never treat an old source response as an event-time quote.
                age=(now_ms-int(row["ledger_created_at"].timestamp()*1000))/1000
                if age<START_AGE_SECONDS or age>MAX_PROOF_AGE_SECONDS:
                    counters["expired"]+=1
                    continue
                if quoted["provider_time"].timestamp()*1000<row["ledger_created_at"].timestamp()*1000:
                    counters["expired"]+=1
                    continue
                async with pool.acquire() as conn:
                    result=await conn.execute(
                        """insert into public.veto_research_h024_quote(
                          proof_id,protocol_id,venue,symbol,provider_symbol,provider_time,
                          bid_price,ask_price,bid_quantity,ask_quantity,spread_bps,
                          body_sha256,body_raw
                        ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
                        on conflict(proof_id,venue) do nothing""",
                        row["proof_id"],PROTOCOL,venue,symbol,
                        quoted["provider_symbol"],quoted["provider_time"],
                        quoted["bid_price"],quoted["ask_price"],
                        quoted["bid_quantity"],quoted["ask_quantity"],quoted["spread_bps"],
                        digest,body,
                    )
                if result=="INSERT 0 1":
                    counters["written"]+=1
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                counters["unavailable"]+=1
                # Avoid printing raw responses, tokens, connection settings.
                print(json.dumps({"service":"h024-quote-witness",
                  "venue":venue,"symbol":symbol,"state":"EXTERNAL_SOURCE_UNAVAILABLE",
                  "error":type(exc).__name__,"reason":str(exc)[:120],
                  "fills":False,"alpha":False}))
    return counters


async def capture_loop(pool:asyncpg.Pool,*,interval_seconds:int=20)->None:
    if not 15<=interval_seconds<=120:
        raise ValueError("H024_INVALID_POLL_CADENCE")
    print(json.dumps({"service":"h024-quote-witness","state":"OPT_IN_ACTIVE",
      "protocol":PROTOCOL,"venues":list(VENUES),"historicalBackfill":False,
      "providerSigned":False,"eventTimeExecutionQuote":False,"liveTrading":False}))
    while True:
        try:
            async with asyncio.timeout(50):
                report=await capture_tick(pool)
            if report["eligible"] or report["written"]:
                print(json.dumps({"service":"h024-quote-witness","state":"POLL",
                   "trading":False,**report}))
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(json.dumps({"service":"h024-quote-witness","state":"ISOLATED_FAILED",
              "error":type(exc).__name__,"reason":str(exc)[:130],"trading":False}))
        await asyncio.sleep(interval_seconds)
