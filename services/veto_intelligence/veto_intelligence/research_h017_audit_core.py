"""Independent, READ-ONLY H017 mathematical evidence verifier.

This verifier is intentionally separate from the runtime writer. It recomputes
every frozen prediction and scored/censored outcome FROM the accepted source
marks, then constructs a canonical SHA-256 audit fingerprint. This is evidence
of internal record consistency, NOT independent exchange provenance, p-values,
forecast skill, alpha or trading authority.
"""
from __future__ import annotations

from dataclasses import asdict,dataclass
from datetime import datetime,timezone
from decimal import Decimal
from hashlib import sha256
import json
import math
from typing import Any,Sequence

from .research_h017_core import (
    make_h017_forecast,score_h017_forecast,
    ForwardVolForecast,PROTOCOL,
)


@dataclass(frozen=True,slots=True)
class H017Audit:
    protocol:str
    research_authority:str
    source_authenticity:str
    status:str
    observation_count:int
    expected_forecast_count:int
    recorded_forecast_count:int
    expected_outcome_count:int
    recorded_outcome_count:int
    censored_outcomes:int
    missed_worker_outcomes:int
    error_count:int
    errors:tuple[str,...]
    canonical_sha256:str


def _as_utc(ts:datetime)->datetime:
    if not isinstance(ts,datetime) or ts.tzinfo is None:
        raise ValueError("H017_AUDIT_NON_UTC_CLOCK")
    return ts.astimezone(timezone.utc)


def _price(value:Any)->float:
    n=float(value)
    if not math.isfinite(n) or n<=0:
        raise ValueError("H017_AUDIT_INVALID_SOURCE_PRICE")
    return n


def _close(actual:Any,expected:float,*,eps:float=0.00001)->bool:
    if actual is None:
        return False
    try:
        n=float(actual)
    except (ValueError,TypeError,OverflowError):
        return False
    return math.isfinite(n) and abs(n-expected)<=eps


def audit_h017(
    *,preregistered_at:datetime,
    observations:Sequence[dict[str,Any]],
    forecasts:Sequence[dict[str,Any]],
    outcomes:Sequence[dict[str,Any]],
)->H017Audit:
    """Recompute entire post-registration chronology, without DB writes.

    Expected source row keys: market_ts, reference_price
    Forecast row keys: forecast_ts, reference_price, baseline_abs_bps,
                       challenger_abs_bps, protocol
    Outcome row keys: forecast_ts, outcome_ts, status, realized_abs_bps,
                      baseline_error_bps2, challenger_error_bps2, delta_bps2
    """
    start=_as_utc(preregistered_at)
    data:list[tuple[datetime,float]]=[]
    prev=start
    errors:list[str]=[]
    for row in observations:
        ts=_as_utc(row["market_ts"])
        mark=_price(row["reference_price"])
        if ts<=prev:
            raise ValueError("H017_AUDIT_SOURCE_NON_MONOTONIC_OR_PRECOMMIT")
        data.append((ts,mark))
        prev=ts

    predicted_by_ts:dict[datetime,ForwardVolForecast]={}
    for idx in range(len(data)):
        result=make_h017_forecast(data[max(0,idx-32):idx+1],preregistered_at=start)
        if result is not None:
            predicted_by_ts[result.timestamp]=result
    received_by_ts:dict[datetime,dict[str,Any]]={}
    for row in forecasts:
        ts=_as_utc(row["forecast_ts"])
        if ts in received_by_ts:
            errors.append("DUPLICATE_FROZEN_FORECAST:"+ts.isoformat())
        received_by_ts[ts]=row
        expected=predicted_by_ts.get(ts)
        if expected is None:
            errors.append("FORECAST_WITHOUT_33_ELIGIBLE_MARKS:"+ts.isoformat())
            continue
        if row["protocol"]!=PROTOCOL or not _close(row["reference_price"],expected.reference_price,eps=0.0000001) or (
            not _close(row["baseline_abs_bps"],expected.baseline_abs_return_bps) or
            not _close(row["challenger_abs_bps"],expected.challenger_abs_return_bps)
        ):
            errors.append("FROZEN_FORECAST_DIFFERS_FROM_SOURCE:"+ts.isoformat())
    for ts in predicted_by_ts:
        if ts not in received_by_ts:
            errors.append("EXPECTED_FORECAST_NOT_WRITTEN:"+ts.isoformat())

    expected_outcomes:dict[datetime,Any]={}
    for i,(ts,mark) in enumerate(data):
        expected=predicted_by_ts.get(ts)
        if expected is not None and i+1<len(data):
            next_ts,next_mark=data[i+1]
            expected_outcomes[ts]=score_h017_forecast(
                expected,observed_ts=next_ts,observed_price=next_mark)
    received_outcomes:dict[datetime,dict[str,Any]]={}
    for row in outcomes:
        ts=_as_utc(row["forecast_ts"])
        if ts in received_outcomes:
            errors.append("DUPLICATE_SCORED_OUTCOME:"+ts.isoformat())
        received_outcomes[ts]=row
        expected=expected_outcomes.get(ts)
        if expected is None:
            errors.append("OUTCOME_FOR_MISSING_OR_UNMATURED_FORECAST:"+ts.isoformat())
            continue
        out_ts=_as_utc(row["outcome_ts"])
        if row["status"]=="MISSED_WORKER_CENSORED":
            # The real immediately-next source mark existed, but H017 was
            # not evaluating on that tick. Resume is explicitly censored,
            # NEVER retroactively scored on the intervening missed event.
            # Verify the resumed timestamp is another ACCEPTED source mark.
            observed_ts={item[0] for item in data}
            if out_ts<=expected.realized_ts or out_ts not in observed_ts:
                errors.append("WORKER_CENSOR_HAS_NO_LATER_ACCEPTED_MARK:"+ts.isoformat())
            if any(row[k] is not None for k in (
                "realized_abs_bps","baseline_error_bps2",
                "challenger_error_bps2","delta_bps2"
            )):
                errors.append("WORKER_CENSOR_CONTAINS_FAKE_SCORE:"+ts.isoformat())
            continue
        if out_ts!=expected.realized_ts or row["status"]!=expected.status:
            errors.append("WRONG_NEXT_EVENT_OR_CENSOR_STATUS:"+ts.isoformat())
            continue
        if expected.status=="GAP_CENSORED":
            if any(row[k] is not None for k in (
              "realized_abs_bps","baseline_error_bps2",
              "challenger_error_bps2","delta_bps2"
            )):
                errors.append("CENSORED_OUTCOME_CONTAINS_FAKE_SCORE:"+ts.isoformat())
        elif not (
            _close(row["realized_abs_bps"],expected.realized_abs_return_bps) and
            _close(row["baseline_error_bps2"],expected.baseline_squared_error_bps2,eps=0.001) and
            _close(row["challenger_error_bps2"],expected.challenger_squared_error_bps2,eps=0.001) and
            _close(row["delta_bps2"],expected.delta_bps2,eps=0.001)
        ):
            errors.append("PAIRED_LOSS_ARITHMETIC_MISMATCH:"+ts.isoformat())
    for ts in expected_outcomes:
        if ts not in received_outcomes:
            errors.append("NEXT_SOURCE_EVENT_NOT_SCORED:"+ts.isoformat())

    # Canonical projection uses SOURCE values + all raw evidence exactly, not
    # generated expected results, so a change of stored rows changes the digest.
    def normalized(row:dict[str,Any])->dict[str,str|None]:
        return {
            str(k):(_as_utc(v).isoformat() if isinstance(v,datetime) else (
                None if v is None else str(v)))
            for k,v in sorted(row.items())
        }
    payload={
        "protocol":PROTOCOL,"registered_at":start.isoformat(),
        "observations":[normalized(x) for x in observations],
        "forecasts":[normalized(x) for x in forecasts],
        "outcomes":[normalized(x) for x in outcomes],
    }
    fingerprint=sha256(json.dumps(payload,sort_keys=True,
        separators=(",",":"),ensure_ascii=False).encode("utf-8")).hexdigest()
    return H017Audit(
        protocol=PROTOCOL,research_authority="NOT_VALIDATED",
        source_authenticity="UNVERIFIED_CANONICAL_FEATURE",
        status=("DISCREPANCIES" if errors else (
          "NO_PROSPECTIVE_MARKS" if not observations else (
          "COLLECTING" if not received_outcomes else "INTERNALLY_RECONCILED"))),
        observation_count=len(data),
        expected_forecast_count=len(predicted_by_ts),
        recorded_forecast_count=len(forecasts),
        expected_outcome_count=len(expected_outcomes),
        recorded_outcome_count=len(outcomes),
        censored_outcomes=sum(1 for r in outcomes if r["status"] in
                              ("GAP_CENSORED","MISSED_WORKER_CENSORED")),
        missed_worker_outcomes=sum(1 for r in outcomes if r["status"]=="MISSED_WORKER_CENSORED"),
        error_count=len(errors),errors=tuple(errors[:100]),
        canonical_sha256=fingerprint,
    )
