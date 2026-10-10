"""Financial Frontier H022 — FROZEN two-venue prospective 1-hour holdout.

Pure scorer, no networking, brokerage, DB, trading or worker side effects.
Cross-venue hourly portability of H017's fixed 8-vs-32 research *question*;
NOT a direct replication of its one-minute prospective experiment, and NOT
statistically independent regimes. All calendar times and thresholds are
pre-committed at public/research/replication-022-protocol.json.
"""
from __future__ import annotations

from collections import deque
from dataclasses import asdict,dataclass
from datetime import datetime,timezone
from hashlib import sha256
import json
import math
from typing import Iterable

START_EPOCH=1791676800  # 2026-10-11 00:00:00 UTC
END_EPOCH=1796860800    # 2026-12-10 00:00:00 UTC (exclusive)
SECONDS=3600
HOURS_EXPECTED=(END_EPOCH-START_EPOCH)//SECONDS
MIN_SCORED=1000
MAX_MISSING_FRACTION=0.05
PROTOCOL="financial-frontier-independent-holdout-022-v1"
EXPERIMENT="H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1"
VENUES={"OKX":"BTC-USDT","COINBASE":"BTC-USD"}


@dataclass(frozen=True,slots=True)
class Candle:
    open_ts:int
    close:float
    volume:float
    venue:str


@dataclass(frozen=True,slots=True)
class VenueAudit:
    venue:str
    instrument:str
    recordedCandles:int
    expectedCandles:int
    missingCandles:int
    missingFraction:float
    gapInterruptions:int
    censoredPendingForecasts:int
    pairedScored:int
    baselineMseBps2:float|None
    challengerMseBps2:float|None
    descriptiveDeltaBps2:float|None
    actualFirstBarUtc:str|None
    actualLastBarUtc:str|None
    sourceRowsSha256:str
    status:str


@dataclass(frozen=True,slots=True)
class ReplicationAudit:
    protocol:str
    experimentId:str
    asOfUtc:str
    researchAuthority:str
    independentPeerReviewed:bool
    validatedAlpha:bool
    realTradingEnabled:bool
    crossHorizonPortabilityOnly:bool
    venues:tuple[VenueAudit,...]
    status:str
    interpretation:str


def _timestamp(ts:int)->str:
    return datetime.fromtimestamp(ts,tz=timezone.utc).isoformat().replace("+00:00","Z")


def check_candles(candles:Iterable[Candle],venue:str)->list[Candle]:
    if venue not in VENUES:
        raise ValueError("H022_VENUE_NOT_PREREGISTERED")
    rows=list(candles)
    prev=-1
    for c in rows:
        if c.venue!=venue or isinstance(c.open_ts,bool) or not isinstance(c.open_ts,int) or (
            c.open_ts<START_EPOCH or c.open_ts>=END_EPOCH or c.open_ts%SECONDS!=0
        ):
            raise ValueError("H022_OUTSIDE_FROZEN_VENUE_TIMEGRID")
        if c.open_ts<=prev:
            raise ValueError("H022_DUPLICATE_OR_UNSORTED_SOURCE_CANDLE")
        if not (math.isfinite(c.close) and c.close>0 and
                math.isfinite(c.volume) and c.volume>=0):
            raise ValueError("H022_NONFINITE_SOURCE_CANDLE")
        prev=c.open_ts
    return rows


def evaluate_venue(candles:Iterable[Candle],venue:str,*,now_epoch:int)->VenueAudit:
    rows=check_candles(candles,venue)
    if not isinstance(now_epoch,int) or isinstance(now_epoch,bool) or now_epoch<0:
        raise ValueError("H022_INVALID_EVALUATION_CLOCK")
    # SOURCE-FETCH RECEIPTS must have completed at the time the evaluator is
    # called. This catches premature/incomplete API OHLC candles.
    if any(c.open_ts+SECONDS>now_epoch for c in rows):
        raise ValueError("H022_UNCLOSED_FUTURE_CANDLE")
    count=len(rows)
    missing=HOURS_EXPECTED-count
    if missing<0:
        raise ValueError("H022_EXCESS_SOURCE_CANDLES")
    status="AWAITING_HOLDOUT" if now_epoch<START_EPOCH else (
        "COLLECTING_NOT_COMPLETE" if now_epoch<END_EPOCH else "INSUFFICIENT_EVIDENCE")
    original=[(c.open_ts,format(c.close,".12g"),format(c.volume,".12g")) for c in rows]
    digest=sha256(json.dumps(original,separators=(",",":"),
        ensure_ascii=True).encode("utf-8")).hexdigest()

    # Both candidate and control see identical strictly past returns.
    # A frozen prediction from a closed hourly bar is evaluated ONLY on the
    # next complete, contiguous hourly close; any gap resets all warmup.
    recent:deque[float]=deque(maxlen=32)
    last:Candle|None=None
    pending:tuple[float,float]|None=None
    baseline_sq:list[float]=[]
    candidate_sq:list[float]=[]
    gaps=0
    censored=0
    for current in rows:
        contiguous=last is not None and current.open_ts-last.open_ts==SECONDS
        if last is not None and not contiguous:
            gaps+=1
            if pending is not None:
                censored+=1
            recent.clear()
            pending=None
        if contiguous:
            actual=abs(math.log(current.close/last.close))*10000
            if pending is not None:
                baseline_sq.append((actual-pending[0])**2)
                candidate_sq.append((actual-pending[1])**2)
            recent.append(actual)
        # A new prediction may be frozen from t's completed candle *after*
        # scoring prediction t-1 against t; never from the target at t+1.
        pending=(sum(recent)/32,sum(list(recent)[-8:])/8) if len(recent)==32 else None
        last=current
    scored=len(baseline_sq)
    if scored!=len(candidate_sq):
        raise AssertionError("H022_UNPAIRED_SCORES")
    bm=sum(baseline_sq)/scored if scored else None
    cm=sum(candidate_sq)/scored if scored else None
    delta=(bm-cm) if bm is not None and cm is not None else None
    if now_epoch>=END_EPOCH and scored>=MIN_SCORED and (
        missing/HOURS_EXPECTED)<=MAX_MISSING_FRACTION:
        # Even fully completed external venue data is descriptive ONLY.
        status="DESCRIPTIVE_ONLY"
    return VenueAudit(
        venue=venue,instrument=VENUES[venue],
        recordedCandles=count,expectedCandles=HOURS_EXPECTED,
        missingCandles=missing,missingFraction=missing/HOURS_EXPECTED,
        gapInterruptions=gaps,censoredPendingForecasts=censored,
        pairedScored=scored,
        baselineMseBps2=bm,challengerMseBps2=cm,
        descriptiveDeltaBps2=delta,
        actualFirstBarUtc=_timestamp(rows[0].open_ts) if rows else None,
        actualLastBarUtc=_timestamp(rows[-1].open_ts) if rows else None,
        sourceRowsSha256=digest,status=status,
    )


def evaluate_h022(
    candles:dict[str,Iterable[Candle]],*,now_epoch:int,
)->ReplicationAudit:
    if set(candles)!=set(VENUES):
        raise ValueError("H022_BOTH_FIXED_VENUES_REQUIRED")
    outputs=tuple(evaluate_venue(candles[v],v,now_epoch=now_epoch)
                  for v in ("OKX","COINBASE"))
    all_complete=all(v.status=="DESCRIPTIVE_ONLY" for v in outputs)
    status="DESCRIPTIVE_ONLY" if all_complete else (
        "AWAITING_HOLDOUT" if now_epoch<START_EPOCH else
        "COLLECTING_NOT_COMPLETE" if now_epoch<END_EPOCH else
        "INSUFFICIENT_EVIDENCE")
    return ReplicationAudit(
        protocol=PROTOCOL,experimentId=EXPERIMENT,
        asOfUtc=_timestamp(now_epoch),researchAuthority="NOT_VALIDATED",
        independentPeerReviewed=False,validatedAlpha=False,
        realTradingEnabled=False,crossHorizonPortabilityOnly=True,
        venues=outputs,status=status,
        interpretation=(
         "Two distinct venue candle feeds and a future UTC holdout are "
         "still exposed to common BTC macro shocks, mixed USD/USDT quoting "
         "and no signed source receipts. No p-values, alpha, direction, "
         "real fills, horizon-equivalence to H017 or independently "
         "replicated trading advantage can be claimed."
        ),
    )
