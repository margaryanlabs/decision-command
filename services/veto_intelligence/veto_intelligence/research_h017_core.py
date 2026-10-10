"""Financial Frontier H017: registered NEXT-observation volatility-forecast experiment.

Hypothesis (exploratory, NOT E0/E1/E2): can the mean absolute log return
over the last eight NEW, sequential BTC observations predict the next
absolute log return more accurately than the fixed last-32 baseline?

Both models are fixed before prospective collection. No orders. No live
trading authority. No market execution price or independently authenticated
source. Each forecast is committed at observation t and may be scored ONLY
when a newer, sequence-adjacent eligible observation t+1 appears.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import math
from typing import Sequence

PROTOCOL = "financial-frontier-h017-v1"
HYPOTHESIS_ID = "H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32"
SYMBOL = "BTC"
WARMUP_RETURNS = 32
CHALLENGER_RETURNS = 8
BASELINE_RETURNS = 32
MIN_GAP_SECONDS = 60
MAX_GAP_SECONDS = 150
MIN_PAIRED_SCORES = 1000
MIN_WALL_DAYS = 7


@dataclass(frozen=True, slots=True)
class ForwardVolForecast:
    timestamp: datetime
    reference_price: float
    baseline_abs_return_bps: float
    challenger_abs_return_bps: float
    protocol: str = PROTOCOL


@dataclass(frozen=True, slots=True)
class ForwardVolOutcome:
    forecast_ts: datetime
    realized_ts: datetime
    realized_abs_return_bps: float | None
    baseline_squared_error_bps2: float | None
    challenger_squared_error_bps2: float | None
    delta_bps2: float | None
    status: str


def _aware(ts: datetime) -> datetime:
    if not isinstance(ts, datetime) or ts.tzinfo is None:
        raise ValueError("H017_REQUIRES_UTC_TIMESTAMPS")
    return ts.astimezone(timezone.utc)


def _finite_price(p: float) -> float:
    if not isinstance(p,(int,float)) or not math.isfinite(p) or p<=0:
        raise ValueError("H017_INVALID_MARKET_PRICE")
    return float(p)


def make_h017_forecast(
    history: Sequence[tuple[datetime,float]],
    *,
    preregistered_at: datetime,
) -> ForwardVolForecast | None:
    """Use ONLY post-precommit contiguous observed source marks ending at t.

    Insufficient warmup or a missing >=60s/<=150s successive source interval
    resets the sample; the engine NEVER supplements with historical samples
    that existed before the experiment was registered.
    """
    pre=_aware(preregistered_at)
    if not history:
        return None
    clean:list[tuple[datetime,float]]=[]
    last:datetime|None=None
    for timestamp,raw_price in history:
        ts=_aware(timestamp)
        price=_finite_price(raw_price)
        if ts<=pre:
            raise ValueError("H017_BEFORE_PREREGISTRATION")
        if last is not None:
            sec=(ts-last).total_seconds()
            if sec<=0:
                raise ValueError("H017_NON_MONOTONIC_MARKS")
            if sec<MIN_GAP_SECONDS or sec>MAX_GAP_SECONDS:
                clean=[]
        clean.append((ts,price))
        last=ts
    if len(clean)<WARMUP_RETURNS+1:
        return None
    marks=clean[-(WARMUP_RETURNS+1):]
    returns=[abs(math.log(marks[i][1]/marks[i-1][1]))*10_000
             for i in range(1,len(marks))]
    baseline=sum(returns[-BASELINE_RETURNS:])/BASELINE_RETURNS
    challenger=sum(returns[-CHALLENGER_RETURNS:])/CHALLENGER_RETURNS
    return ForwardVolForecast(
        timestamp=marks[-1][0], reference_price=marks[-1][1],
        baseline_abs_return_bps=baseline,
        challenger_abs_return_bps=challenger,
    )


def decide_h017_outcome(
    previous:ForwardVolForecast, *,
    first_unseen_source_ts:datetime,
    observed_ts:datetime,
    observed_price:float,
)->ForwardVolOutcome:
    """Never score a later source event if the worker missed next tick.

    If an earlier accepted event followed the frozen forecast while this
    research worker was offline, the *current* event closes that pending
    forecast with a zero-metric incident record. No retroactive score is
    computed, even if the missed event is still in PostgreSQL.
    """
    first=_aware(first_unseen_source_ts)
    now=_aware(observed_ts)
    prior=_aware(previous.timestamp)
    _finite_price(observed_price)
    if first<=prior or now<first:
        raise ValueError("H017_INVALID_SOURCE_SUCCESSION")
    if first<now:
        return ForwardVolOutcome(
            prior,now,None,None,None,None,"MISSED_WORKER_CENSORED",
        )
    return score_h017_forecast(
        previous,observed_ts=now,observed_price=observed_price,
    )


def score_h017_forecast(
    previous:ForwardVolForecast, *,
    observed_ts:datetime,
    observed_price:float,
) -> ForwardVolOutcome:
    """Score an already precommitted forecast on its *next* observation only.

    Database layer must ensure that previous forecast is the latest as of t
    and that an outcome is never overwritten (append-only unique forecast_ts).
    Gaps censor the prior prediction; they are not filled with history.
    """
    if previous.protocol!=PROTOCOL:
        raise ValueError("H017_FORECAST_PROTOCOL_MISMATCH")
    time=_aware(observed_ts)
    prior=_aware(previous.timestamp)
    price=_finite_price(observed_price)
    ref=_finite_price(previous.reference_price)
    for v in (previous.baseline_abs_return_bps,previous.challenger_abs_return_bps):
        if not math.isfinite(v) or v<0:
            raise ValueError("H017_INVALID_FROZEN_FORECAST")
    gap=(time-prior).total_seconds()
    if gap<=0:
        raise ValueError("H017_OUTCOME_NOT_AFTER_FORECAST")
    if not MIN_GAP_SECONDS<=gap<=MAX_GAP_SECONDS:
        return ForwardVolOutcome(prior,time,None,None,None,None,"GAP_CENSORED")
    actual=abs(math.log(price/ref))*10_000
    baseline_error=(actual-previous.baseline_abs_return_bps)**2
    challenger_error=(actual-previous.challenger_abs_return_bps)**2
    return ForwardVolOutcome(
        prior,time,actual,baseline_error,challenger_error,
        baseline_error-challenger_error,"SCORED",
    )
